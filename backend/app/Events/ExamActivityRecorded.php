<?php

namespace App\Events;

use App\Models\ExamActivityLog;
use App\Models\ExamSession;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class ExamActivityRecorded implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(
        public ExamSession $session,
        public ExamActivityLog $activity
    ) {}

    public function broadcastOn(): array
    {
        return [
            new Channel('exam.monitoring.' . $this->session->exam_id),
            new Channel('exam.monitoring.all'),
        ];
    }

    public function broadcastAs(): string
    {
        return 'exam.activity';
    }
}
