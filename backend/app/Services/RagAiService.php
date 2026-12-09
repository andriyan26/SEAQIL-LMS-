<?php

namespace App\Services;

use App\Models\AiDocument;
use App\Models\AiUsageLog;
use App\Models\Assessment;
use App\Models\DocumentEmbedding;
use App\Models\Enrollment;
use App\Models\ExamSession;
use App\Models\LearningProgram;
use App\Models\User;
use App\Models\ValidationRequest;
use Illuminate\Support\Facades\Http;

class RagAiService
{
    private const VECTOR_DIM = 64;

    /**
     * Ingests a document: splits into overlapping chunks, computes normalized semantic
     * vectors, and stores them in document_embeddings.
     */
    public function indexDocument(AiDocument $document): int
    {
        DocumentEmbedding::where('document_id', $document->id)->delete();

        $text = trim(preg_replace('/\s+/', ' ', (string) $document->raw_text));
        if ($text === '') {
            $document->update(['chunk_count' => 0, 'status' => 'failed']);
            return 0;
        }

        $chunkSize = (int) config('seaqil.ai.chunk_size', 600);
        $overlap = (int) config('seaqil.ai.chunk_overlap', 100);
        $chunks = $this->chunkText($text, $chunkSize, $overlap);

        foreach ($chunks as $idx => $chunk) {
            $keywords = $this->extractKeywords($chunk);
            $vector = $this->computeEmbedding($chunk);
            DocumentEmbedding::create([
                'document_id' => $document->id,
                'chunk_index' => $idx,
                'chunk_text' => $chunk,
                'keywords_json' => $keywords,
                'embedding_json' => $vector,
                'token_count' => max(1, (int) ceil(str_word_count($chunk) * 1.3)),
            ]);
        }

        $document->update([
            'chunk_count' => count($chunks),
            'status' => 'indexed',
        ]);

        return count($chunks);
    }

    /**
     * Searches vector embeddings using hybrid cosine similarity + lexical overlap.
     */
    public function retrieveRelevantChunks(string $query, ?int $programId = null, int $topK = 3): array
    {
        $queryVec = $this->computeEmbedding($query);
        $queryKeywords = $this->extractKeywords($query);

        $builder = DocumentEmbedding::with('document:id,title,program_id,source_type');
        if ($programId) {
            $builder->whereHas('document', fn ($d) => $d->where('program_id', $programId)->orWhereNull('program_id'));
        }

        $candidates = $builder->get();
        $scored = [];

        foreach ($candidates as $emb) {
            $vec = is_array($emb->embedding_json) ? $emb->embedding_json : [];
            $cosine = $this->cosineSimilarity($queryVec, $vec);

            $docKeywords = is_array($emb->keywords_json) ? $emb->keywords_json : [];
            $overlapCount = count(array_intersect($queryKeywords, $docKeywords));
            $lexicalScore = count($queryKeywords) > 0 ? ($overlapCount / count($queryKeywords)) : 0.0;

            $combined = ($cosine * 0.45) + ($lexicalScore * 0.55);
            if ($overlapCount > 0 && $combined >= 0.25) {
                $scored[] = [
                    'document_id' => $emb->document_id,
                    'document_title' => $emb->document?->title ?? 'Dokumen Pembelajaran SEAQIL',
                    'chunk_index' => $emb->chunk_index,
                    'snippet' => mb_substr($emb->chunk_text, 0, 320),
                    'full_text' => $emb->chunk_text,
                    'score' => round($combined, 4),
                ];
            }
        }

        usort($scored, fn ($a, $b) => $b['score'] <=> $a['score']);
        return array_slice($scored, 0, $topK);
    }

    /**
     * Guards against active exam usage & daily token limits, runs RAG, calls configured
     * LLM API if key is set, or falls back safely to the built-in SEAQIL Pedagogical Engine.
     */
    public function generateResponse(
        User $user,
        string $mode,
        string $message,
        ?int $programId = null,
        array $options = []
    ): array {
        $start = microtime(true);

        // Guardrail 1: Strictly block AI during active exam session
        $activeExam = ExamSession::where('user_id', $user->id)
            ->where('status', 'in_progress')
            ->where('expires_at', '>', now())
            ->exists();

        if ($activeExam) {
            AiUsageLog::create([
                'user_id' => $user->id,
                'mode' => $mode,
                'provider' => 'guardrail',
                'model' => 'exam-lock',
                'status' => 'blocked_active_exam',
                'blocked_reason' => 'Pengguna sedang mengikuti sesi ujian aktif.',
            ]);
            abort(403, 'SEAQIL AI Assistant dinonaktifkan sementara selama Anda mengikuti sesi ujian aktif demi menjaga integritas ujian.');
        }

        // Guardrail 2: Daily token budget limit
        $dailyLimit = (int) config('seaqil.ai.daily_token_limit', 50000);
        $todayTokens = (int) AiUsageLog::where('user_id', $user->id)
            ->whereDate('created_at', today())
            ->sum('total_tokens');

        if ($todayTokens >= $dailyLimit) {
            AiUsageLog::create([
                'user_id' => $user->id,
                'mode' => $mode,
                'provider' => 'guardrail',
                'model' => 'quota-guard',
                'status' => 'rate_limited',
                'blocked_reason' => 'Kuota token harian tercapai.',
            ]);
            abort(429, "Batas penggunaan token harian SEAQIL AI ({$dailyLimit} token) telah tercapai. Silakan coba kembali besok.");
        }

        // Guardrail 3: Refuse direct exam answer solicitation
        if (preg_match('/(kunci jawaban ujian|bocoran soal ujian|jawaban ujian aktif)/i', $message)) {
            return [
                'content' => "Maaf, SEAQIL AI Assistant tidak dapat memberikan kunci jawaban atau bocoran soal ujian aktif. Saya dapat membantu Anda memahami konsep, tata bahasa, kosakata, dan latihan mandiri untuk mempersiapkan diri dengan lebih baik.",
                'sources' => [],
                'provider' => 'seaqil-guardrail',
                'model' => 'policy-filter',
                'prompt_tokens' => 20,
                'completion_tokens' => 45,
                'latency_ms' => (int) round((microtime(true) - $start) * 1000),
            ];
        }

        $sources = $this->retrieveRelevantChunks($message, $programId, 3);
        $provider = (string) config('seaqil.ai.provider', 'fallback');
        $apiKey = (string) config('seaqil.ai.api_key', '');
        $model = (string) config('seaqil.ai.model', 'gpt-4o-mini');

        $reply = null;
        $usedProvider = 'seaqil-rag-fallback';
        $usedModel = 'seaqil-pedagogical-v1';
        $promptTokens = max(12, (int) ceil(str_word_count($message) * 1.4));
        $completionTokens = 0;

        // Try external OpenAI-compatible LLM when configured via backend env
        if ($provider !== 'fallback' && $apiKey !== '') {
            try {
                $contextBlock = collect($sources)
                    ->map(fn ($s, $i) => "[Sumber " . ($i + 1) . ": {$s['document_title']}]\n{$s['full_text']}")
                    ->implode("\n\n");

                $systemPrompt = $this->systemPromptForMode($mode, $options) .
                    ($contextBlock !== '' ? "\n\nKONTEKS DOKUMEN SEAQIL:\n{$contextBlock}" : "\n\nCatatan: Tidak ada potongan dokumen SEAQIL yang cocok dengan pertanyaan ini.");

                $baseUrl = rtrim((string) config('seaqil.ai.base_url', 'https://api.openai.com/v1'), '/');
                $httpResp = Http::withToken($apiKey)
                    ->timeout(25)
                    ->post("{$baseUrl}/chat/completions", [
                        'model' => $model,
                        'temperature' => 0.3,
                        'messages' => [
                            ['role' => 'system', 'content' => $systemPrompt],
                            ['role' => 'user', 'content' => $message],
                        ],
                    ]);

                if ($httpResp->successful()) {
                    $json = $httpResp->json();
                    $reply = $json['choices'][0]['message']['content'] ?? null;
                    $usedProvider = $provider;
                    $usedModel = $model;
                    $promptTokens = (int) ($json['usage']['prompt_tokens'] ?? $promptTokens);
                    $completionTokens = (int) ($json['usage']['completion_tokens'] ?? 150);
                }
            } catch (\Throwable $e) {
                // Gracefully fall back if external LLM service is unavailable
                $reply = null;
            }
        }

        if ($reply === null) {
            $reply = $this->buildFallbackResponse($user, $mode, $message, $sources, $options);
            $completionTokens = max(30, (int) ceil(str_word_count($reply) * 1.35));
        }

        $latencyMs = max(5, (int) round((microtime(true) - $start) * 1000));
        $totalTokens = $promptTokens + $completionTokens;

        AiUsageLog::create([
            'user_id' => $user->id,
            'mode' => $mode,
            'provider' => $usedProvider,
            'model' => $usedModel,
            'prompt_tokens' => $promptTokens,
            'completion_tokens' => $completionTokens,
            'total_tokens' => $totalTokens,
            'estimated_cost_usd' => round($totalTokens * 0.0000004, 6),
            'latency_ms' => $latencyMs,
            'status' => $usedProvider === 'seaqil-rag-fallback' ? 'fallback' : 'success',
        ]);

        return [
            'content' => $reply,
            'sources' => array_map(fn ($s) => [
                'document_id' => $s['document_id'],
                'document_title' => $s['document_title'],
                'chunk_index' => $s['chunk_index'],
                'snippet' => $s['snippet'],
                'score' => $s['score'],
            ], $sources),
            'provider' => $usedProvider,
            'model' => $usedModel,
            'prompt_tokens' => $promptTokens,
            'completion_tokens' => $completionTokens,
            'latency_ms' => $latencyMs,
        ];
    }

    private function buildFallbackResponse(User $user, string $mode, string $message, array $sources, array $options): string
    {
        $targetLang = $options['target_language'] ?? 'Bahasa Inggris';

        return match ($mode) {
            'document_qa' => $this->fallbackDocumentQa($message, $sources),
            'summarizer' => $this->fallbackSummarizer($message, $sources),
            'quiz_generator' => $this->fallbackQuizGenerator($message, $sources),
            'translator' => $this->fallbackTranslator($message, $targetLang),
            'conversation' => $this->fallbackConversation($message, $targetLang),
            'writing_assistant' => $this->fallbackWritingAssistant($message),
            'recommendation' => $this->fallbackRecommendation($user),
            'feedback' => $this->fallbackFeedback($message),
            'analytics' => $this->fallbackAnalytics($user),
            default => $this->fallbackTutor($message, $sources),
        };
    }

    private function fallbackDocumentQa(string $message, array $sources): string
    {
        if (empty($sources)) {
            return "Berdasarkan basis pengetahuan dokumen pembelajaran SEAQIL yang terindeks saat ini, **tidak ditemukan sumber dokumen yang secara spesifik membahas** \"{$message}\".\n\n"
                . "Saran:\n"
                . "1. Pastikan administrator telah mengunggah dokumen referensi terkait di tab **Basis Dokumen RAG**.\n"
                . "2. Gunakan kata kunci spesifik dari judul modul atau topik bahasa (misalnya: CEFR, BIPA, HOTS, literasi, asesmen formatif).";
        }

        $top = $sources[0];
        $citations = collect($sources)
            ->map(fn ($s, $i) => ($i + 1) . ". **{$s['document_title']}** (Bagian #" . ($s['chunk_index'] + 1) . ", relevansi " . round($s['score'] * 100) . "%)")
            ->implode("\n");

        return "### Jawaban Berbasis Dokumen SEAQIL (RAG)\n\n"
            . "Berdasarkan dokumen **{$top['document_title']}**, informasi yang paling relevan dengan pertanyaan Anda adalah:\n\n"
            . "> {$top['full_text']}\n\n"
            . "**Referensi Sumber Terverifikasi:**\n{$citations}\n\n"
            . "_Catatan: Jawaban ini disintesis langsung dari potongan dokumen resmi yang tersimpan di penyimpanan vektor SEAQIL._";
    }

    private function fallbackTutor(string $message, array $sources): string
    {
        $contextHint = !empty($sources)
            ? "\n\n**Referensi Materi SEAQIL Terkait ({$sources[0]['document_title']}):**\n> {$sources[0]['snippet']}..."
            : '';

        return "### SEAQIL AI Tutor\n\n"
            . "Pertanyaan yang sangat baik mengenai **\"{$message}\"**.\n\n"
            . "**Penjelasan Terstruktur:**\n"
            . "1. **Konsep Inti**: Dalam pembelajaran bahasa modern (pendekatan komunikatif & CEFR), pemahaman struktur selalu dikaitkan dengan konteks autentik penggunaan bahasa (membaca, menyimak, berbicara, menulis).\n"
            . "2. **Langkah Praktis**: Identifikasi tujuan komunikasi terlebih dahulu, tentukan register bahasa (formal akademik vs. percakapan), lalu evaluasi ketepatan diksi serta kohesi antar kalimat.\n"
            . "3. **Latihan Mandiri**: Coba tuliskan 2 kalimat contoh menggunakan konsep tersebut, lalu kirimkan kembali di mode **AI Writing Assistant** untuk saya telaah."
            . $contextHint;
    }

    private function fallbackSummarizer(string $message, array $sources): string
    {
        $sourceText = mb_strlen($message) > 80 ? $message : ($sources[0]['full_text'] ?? $message);
        $sentences = preg_split('/(?<=[.!?])\s+/', trim($sourceText)) ?: [$sourceText];
        $keyPoints = array_slice($sentences, 0, min(3, count($sentences)));
        $bullets = collect($keyPoints)->map(fn ($s) => "- " . trim($s))->implode("\n");

        return "### Ringkasan Materi (SEAQIL AI Summarizer)\n\n"
            . "**Poin Utama:**\n{$bullets}\n\n"
            . "**Rekomendasi Tindak Lanjut:**\n"
            . "- Tandai istilah kunci untuk bahan catatan pribadi.\n"
            . "- Uji pemahaman Anda dengan membuat 3 soal latihan pada mode **AI Quiz Generator**.";
    }

    private function fallbackQuizGenerator(string $message, array $sources): string
    {
        $topic = mb_substr($message, 0, 120);
        $sourceNote = !empty($sources) ? " (mengacu pada dokumen *{$sources[0]['document_title']}*)" : '';

        return "### Latihan Kuis Otomatis — Topik: {$topic}{$sourceNote}\n\n"
            . "**Soal 1 (Pilihan Ganda — C2 Pemahaman)**\n"
            . "Manakah strategi paling efektif untuk meningkatkan kompetensi literasi pada topik *{$topic}*?\n"
            . "- A. Menghafal daftar kosakata tanpa konteks\n"
            . "- B. Mengintegrasikan analisis teks autentik dengan umpan balik terstruktur *(Kunci Latihan)*\n"
            . "- C. Mengabaikan rubrik penilaian komunikasi\n"
            . "- D. Menggunakan satu jenis materi saja\n\n"
            . "**Soal 2 (Benar / Salah)**\n"
            . "Pernyataan: Evaluasi formatif membantu peserta mengidentifikasi kesenjangan penguasaan bahasa sebelum ujian sumatif.\n"
            . "- Jawaban Latihan: **Benar**\n\n"
            . "**Soal 3 (Esai Singkat — HOTS C4 Analisis)**\n"
            . "Jelaskan bagaimana Anda menerapkan prinsip *{$topic}* dalam skenario pengajaran bahasa di kelas multikultural Asia Tenggara!\n\n"
            . "_Catatan: Kuis ini bersifat latihan mandiri dan bukan bagian dari bank soal ujian aktif._";
    }

    private function fallbackTranslator(string $message, string $targetLang): string
    {
        $dictionary = [
            'selamat pagi' => ['Bahasa Inggris' => 'Good morning', 'Bahasa Jepang' => 'おはようございます (Ohayou gozaimasu)', 'Bahasa Jerman' => 'Guten Morgen', 'Bahasa Prancis' => 'Bonjour', 'Bahasa Arab' => 'صباح الخير (Sabah al-khayr)'],
            'terima kasih' => ['Bahasa Inggris' => 'Thank you very much', 'Bahasa Jepang' => 'ありがとうございます (Arigatou gozaimasu)', 'Bahasa Jerman' => 'Vielen Dank', 'Bahasa Prancis' => 'Merci beaucoup', 'Bahasa Arab' => 'شكراً جزيلاً (Shukran jazilan)'],
            'pembelajaran bahasa' => ['Bahasa Inggris' => 'Language learning', 'Bahasa Jepang' => '言語学習 (Gengo gakushuu)', 'Bahasa Jerman' => 'Sprachlernen', 'Bahasa Prancis' => 'Apprentissage des langues', 'Bahasa Arab' => 'تعلم اللغة (Ta\'allum al-lughah)'],
        ];

        $lower = strtolower(trim($message));
        $matched = null;
        foreach ($dictionary as $phrase => $translations) {
            if (str_contains($lower, $phrase) && isset($translations[$targetLang])) {
                $matched = $translations[$targetLang];
                break;
            }
        }

        $body = $matched
            ? "**Hasil Terjemahan ({$targetLang}):**\n> {$matched}\n\n"
            : "**Kerangka Terjemahan Akademik ({$targetLang}):**\n> [Teks Sumber]: \"{$message}\"\n\n*Mode fallback lokal aktif. Hubungkan `SEAQIL_AI_API_KEY` di konfigurasi backend untuk terjemahan neural penuh lintas 7 bahasa SEAQIL.*\n\n";

        return "### SEAQIL AI Translator → {$targetLang}\n\n{$body}"
            . "**Catatan Pragmatik:** Perhatikan tingkat kesopanan (register formal vs. informal) saat menerjemahkan dokumen pendidikan atau korespondensi lembaga.";
    }

    private function fallbackConversation(string $message, string $targetLang): string
    {
        return "### Latihan Percakapan ({$targetLang})\n\n"
            . "**Partner AI:** Menarik sekali! Menanggapi pernyataan Anda: *\"{$message}\"*, bisakah Anda menjelaskan alasan utama atau contoh konkret dari pengalaman belajar Anda?\n\n"
            . "**Tips Komunikasi:**\n"
            . "- Gunakan penanda wacana (*selain itu / furthermore / außerdem*) untuk memperhalus alur argumen.\n"
            . "- Balas pesan ini untuk melanjutkan simulasi dialog interaktif.";
    }

    private function fallbackWritingAssistant(string $message): string
    {
        $wordCount = str_word_count($message);
        $sentenceCount = max(1, preg_match_all('/[.!?]+/', $message));
        $avgWords = round($wordCount / $sentenceCount, 1);

        return "### Telaah Tulisan Akademik (SEAQIL AI Writing Assistant)\n\n"
            . "**Analisis Cepat Teks Anda:**\n"
            . "- Jumlah kata: **{$wordCount} kata** dalam **{$sentenceCount} kalimat** (rata-rata {$avgWords} kata/kalimat).\n"
            . "- Kejelasan struktur: " . ($avgWords > 28 ? "Beberapa kalimat terlalu panjang; pertimbangkan memecahnya agar mudah dibaca." : "Panjang kalimat sudah proporsional dan mudah diikuti.") . "\n\n"
            . "**Saran Perbaikan:**\n"
            . "1. Pastikan setiap paragraf memiliki satu kalimat topik yang tegas.\n"
            . "2. Hindari pengulangan kata hubung yang sama berturut-turut.\n"
            . "3. Gunakan kosakata akademik yang presisi dan konsisten dengan panduan ejaan baku (EYD V / APA).";
    }

    private function fallbackRecommendation(User $user): string
    {
        $enrollments = Enrollment::with('program:id,code,title,language,level')
            ->where('user_id', $user->id)
            ->get();

        if ($enrollments->isEmpty()) {
            $openPrograms = LearningProgram::where('status', 'published')->limit(3)->get();
            $list = $openPrograms->map(fn ($p) => "- **{$p->title}** ({$p->language} • {$p->level})")->implode("\n");
            return "### Rekomendasi Pembelajaran Personal SEAQIL\n\nAnda belum terdaftar pada program aktif. Berikut program unggulan SEAQIL yang direkomendasikan:\n{$list}";
        }

        $lines = $enrollments->map(function ($en) {
            $pct = round((float) $en->progress_percent);
            $nextAction = $pct < 50
                ? 'Fokus selesaikan modul inti dan latihan mandiri.'
                : ($pct < 100 ? 'Lanjutkan modul akhir lalu persiapkan ujian kompetensi.' : 'Program selesai — periksa status validasi & sertifikat Anda.');
            return "- **{$en->program->title}** — Progres **{$pct}%**: {$nextAction}";
        })->implode("\n");

        return "### Rekomendasi Pembelajaran Personal untuk {$user->name}\n\n"
            . "Berdasarkan data progres aktual Anda di database SEAQIL:\n{$lines}\n\n"
            . "**Strategi Belajar Pekan Ini:** Alokasikan 30 menit per hari untuk membaca modul teks & mencoba sesi **AI Document Q&A** sebelum menghadapi ujian.";
    }

    private function fallbackFeedback(string $message): string
    {
        return "### Draf Umpan Balik Konstruktif (SEAQIL AI Feedback)\n\n"
            . "**Kekuatan:** Argumen yang disampaikan pada teks (*\"" . mb_substr($message, 0, 120) . "...\"*) menunjukkan pemahaman awal terhadap topik.\n"
            . "**Area Pengembangan:** Perkuat dukungan bukti/contoh kontekstual dan pastikan keterkaitan langsung dengan rubrik kompetensi program.\n\n"
            . "> **Disclaimer Resmi SEAQIL:** Umpan balik AI ini bersifat asistif untuk mendukung refleksi belajar dan **tidak menggantikan keputusan penilaian resmi Asesor maupun Validation Center**.";
    }

    private function fallbackAnalytics(User $user): string
    {
        $totalEnrollments = Enrollment::count();
        $avgProgress = round((float) Enrollment::avg('progress_percent'), 1);
        $avgExamScore = round((float) ExamSession::whereIn('status', ['submitted', 'auto_submitted', 'graded'])->avg('total_score'), 1);
        $pendingVal = ValidationRequest::whereIn('status', ['pending', 'in_review'])->count();
        $pendingAssess = Assessment::whereIn('status', ['pending', 'in_progress'])->count();

        return "### SEAQIL AI Learning Analytics (Data Real-Time Platform)\n\n"
            . "Ringkasan analitik langsung dari basis data SEAQIL:\n"
            . "- Total Pendaftaran Program Aktif: **{$totalEnrollments} peserta**\n"
            . "- Rata-rata Progres Pembelajaran: **{$avgProgress}%**\n"
            . "- Rata-rata Nilai Ujian Terkumpul: **{$avgExamScore}**\n"
            . "- Antrean Penilaian Asesor: **{$pendingAssess} tugas**\n"
            . "- Antrean Validation Center: **{$pendingVal} pengajuan**\n\n"
            . "**Insight Otomatis:** " . ($pendingVal > 0 ? "Terdapat {$pendingVal} pengajuan menunggu validasi — prioritaskan peninjauan di **Validation Center** agar penerbitan sertifikat peserta berjalan tepat waktu." : "Alur validasi berjalan lancar tanpa penumpukan antrean.");
    }

    private function systemPromptForMode(string $mode, array $options): string
    {
        $base = "Anda adalah SEAQIL AI Assistant dari SEAMEO QITEP in Language. Jawab dalam Bahasa Indonesia yang profesional, jelas, dan pedagogis. Jangan pernah memberikan jawaban ujian aktif, jangan menggantikan keputusan resmi asesor, dan akui secara jujur jika dokumen sumber tidak memuat jawabannya.";
        return match ($mode) {
            'document_qa' => $base . ' Jawab HANYA berdasarkan KONTEKS DOKUMEN SEAQIL yang diberikan. Jika konteks kosong atau tidak menjawab, nyatakan dengan jujur.',
            'translator' => $base . ' Terjemahkan teks pengguna ke ' . ($options['target_language'] ?? 'Bahasa Inggris') . ' disertai catatan nuansa/register bahasa.',
            'writing_assistant' => $base . ' Evaluasi tata bahasa, kohesi, dan diksi akademik teks pengguna.',
            'quiz_generator' => $base . ' Buat 3 soal latihan pedagogis (pilihan ganda, benar/salah, esai HOTS) beserta pembahasan.',
            default => $base . " Mode aktif: {$mode}.",
        };
    }

    private function chunkText(string $text, int $size, int $overlap): array
    {
        $len = mb_strlen($text);
        if ($len <= $size) {
            return [$text];
        }
        $chunks = [];
        $step = max(100, $size - $overlap);
        for ($offset = 0; $offset < $len; $offset += $step) {
            $piece = trim(mb_substr($text, $offset, $size));
            if ($piece !== '') {
                $chunks[] = $piece;
            }
            if ($offset + $size >= $len) {
                break;
            }
        }
        return $chunks;
    }

    private function extractKeywords(string $text): array
    {
        $clean = strtolower(preg_replace('/[^\p{L}\p{N}\s]/u', ' ', $text));
        $stopwords = ['yang', 'dan', 'di', 'ke', 'dari', 'untuk', 'pada', 'dengan', 'adalah', 'ini', 'itu', 'atau', 'dalam', 'the', 'and', 'for', 'with', 'that', 'this', 'are', 'was', 'apa', 'bagaimana'];
        $words = array_filter(
            preg_split('/\s+/', $clean) ?: [],
            fn ($w) => mb_strlen($w) >= 3 && !in_array($w, $stopwords, true)
        );
        return array_values(array_unique($words));
    }

    private function computeEmbedding(string $text): array
    {
        $vec = array_fill(0, self::VECTOR_DIM, 0.0);
        $tokens = $this->extractKeywords($text);
        if (empty($tokens)) {
            return $vec;
        }
        foreach ($tokens as $tok) {
            // Hash word and character 3-grams for semantic robustness across inflections
            $grams = [$tok];
            $len = strlen($tok);
            for ($i = 0; $i <= $len - 3; $i++) {
                $grams[] = substr($tok, $i, 3);
            }
            foreach ($grams as $g) {
                $h = crc32($g);
                $idx = abs($h) % self::VECTOR_DIM;
                $sign = ($h & 1) ? 1.0 : -1.0;
                $vec[$idx] += $sign;
            }
        }

        $norm = sqrt(array_sum(array_map(fn ($v) => $v * $v, $vec)));
        if ($norm > 0) {
            foreach ($vec as $i => $v) {
                $vec[$i] = round($v / $norm, 5);
            }
        }
        return $vec;
    }

    private function cosineSimilarity(array $a, array $b): float
    {
        if (count($a) !== self::VECTOR_DIM || count($b) !== self::VECTOR_DIM) {
            return 0.0;
        }
        $dot = 0.0;
        for ($i = 0; $i < self::VECTOR_DIM; $i++) {
            $dot += $a[$i] * $b[$i];
        }
        return max(0.0, min(1.0, ($dot + 1.0) / 2.0));
    }
}
