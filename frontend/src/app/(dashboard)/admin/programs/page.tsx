'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Plus,
  Layers,
  FileText,
  Video,
  FileCode2,
  Link2,
  Image as ImageIcon,
  FileSpreadsheet,
  Users,
  CheckCircle2,
  ChevronRight,
  School,
  CalendarPlus,
  FilePlus2,
  Edit3,
  FolderPlus,
  Loader2,
  Paperclip,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import {
  Card,
  FormField,
  LoadingScreen,
  Modal,
  PageHeader,
  StatusBadge,
  ToggleSwitch,
  inputClass,
  textareaClass,
  useToast,
} from '@/components/ui';
import { ApiError } from '@/types';

const SEAQIL_LANGUAGES = [
  'Bahasa Indonesia',
  'Bahasa Inggris',
  'Bahasa Jepang',
  'Bahasa Jerman',
  'Bahasa Prancis',
  'Bahasa Arab',
  'Bahasa Mandarin',
];

const LESSON_TYPES = [
  { key: 'text', label: 'Teks', icon: <FileText className="w-3.5 h-3.5" /> },
  { key: 'video', label: 'Video', icon: <Video className="w-3.5 h-3.5" /> },
  { key: 'pdf', label: 'PDF', icon: <FileSpreadsheet className="w-3.5 h-3.5" /> },
  { key: 'document', label: 'Dokumen', icon: <FileText className="w-3.5 h-3.5" /> },
  { key: 'image', label: 'Gambar', icon: <ImageIcon className="w-3.5 h-3.5" /> },
  { key: 'external_link', label: 'Link', icon: <Link2 className="w-3.5 h-3.5" /> },
  { key: 'interactive', label: 'Interaktif', icon: <FileCode2 className="w-3.5 h-3.5" /> },
];

export default function AdminProgramsPage() {
  const toast = useToast();
  const [programs, setPrograms] = useState<any[]>([]);
  const [selectedProgram, setSelectedProgram] = useState<any>(null);
  const [progressRows, setProgressRows] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Modals
  const [programModal, setProgramModal] = useState<{ open: boolean; editing: any | null }>({ open: false, editing: null });
  const [courseModal, setCourseModal] = useState(false);
  const [classModal, setClassModal] = useState(false);
  const [moduleModal, setModuleModal] = useState<{ open: boolean; courseId?: number; courseTitle?: string }>({ open: false });
  const [lessonModal, setLessonModal] = useState<{ open: boolean; moduleId?: number; moduleTitle?: string }>({ open: false });
  const [resourceModal, setResourceModal] = useState<{ open: boolean; lessonId?: number; lessonTitle?: string }>({ open: false });
  const [assignmentModal, setAssignmentModal] = useState<{ open: boolean; courseId?: number; courseTitle?: string }>({ open: false });
  const [enrollModal, setEnrollModal] = useState(false);

  // Form states
  const [pForm, setPForm] = useState({
    code: '',
    title: '',
    description: '',
    language: 'Bahasa Inggris',
    level: 'Menengah',
    category: 'Pedagogi & HOTS',
    status: 'published',
    start_date: '',
    end_date: '',
    passing_score: 75,
    require_validation: true,
  });
  const [cForm, setCForm] = useState({ code: '', title: '', description: '', estimated_hours: 6, status: 'published' });
  const [clsForm, setClsForm] = useState({ code: '', name: '', course_id: '', schedule_info: 'Selasa & Kamis, 14:00–16:00 WIB', start_date: '', end_date: '', capacity: 40, assessor_id: '' });
  const [mForm, setMForm] = useState({ title: '', description: '', unlock_rule: 'open', is_published: true });
  const [lForm, setLForm] = useState({ title: '', content_type: 'text', content_body: '', media_url: '', duration_minutes: 15, is_downloadable: true, is_published: true });
  const [rForm, setRForm] = useState<{ title: string; resource_type: string; external_url: string; is_downloadable: boolean; file: File | null }>({
    title: '',
    resource_type: 'pdf',
    external_url: '',
    is_downloadable: true,
    file: null,
  });
  const [asgForm, setAsgForm] = useState({ title: '', instructions: '', due_date: '', max_score: 100, allow_file_upload: true });
  const [eForm, setEForm] = useState({ user_id: '', class_id: '', assessor_id: '' });

  const selectProgram = useCallback(async (id: number) => {
    try {
      const [detail, prog] = await Promise.all([
        apiFetch(`/programs/${id}`),
        apiFetch(`/programs/${id}/progress-overview`),
      ]);
      setSelectedProgram(detail.data);
      setProgressRows(prog.data || []);
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    }
  }, [toast]);

  const loadPrograms = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, uRes] = await Promise.all([apiFetch('/programs'), apiFetch('/users?per_page=100')]);
      setPrograms(pRes.data || []);
      setUsers(uRes.data || []);
      if (pRes.data?.length) {
        await selectProgram(pRes.data[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [selectProgram]);

  useEffect(() => {
    loadPrograms();
  }, []);

  const openCreateProgram = () => {
    setPForm({
      code: '',
      title: '',
      description: '',
      language: 'Bahasa Inggris',
      level: 'Menengah',
      category: 'Pedagogi & HOTS',
      status: 'published',
      start_date: '',
      end_date: '',
      passing_score: 75,
      require_validation: true,
    });
    setProgramModal({ open: true, editing: null });
  };

  const openEditProgram = (prog: any) => {
    setPForm({
      code: prog.code || '',
      title: prog.title || '',
      description: prog.description || '',
      language: prog.language || 'Bahasa Inggris',
      level: prog.level || 'Menengah',
      category: prog.category || 'Kompetensi Bahasa',
      status: prog.status || 'published',
      start_date: prog.start_date ? String(prog.start_date).slice(0, 10) : '',
      end_date: prog.end_date ? String(prog.end_date).slice(0, 10) : '',
      passing_score: Number(prog.passing_score ?? 75),
      require_validation: Boolean(prog.require_validation ?? true),
    });
    setProgramModal({ open: true, editing: prog });
  };

  const saveProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...pForm,
        start_date: pForm.start_date || null,
        end_date: pForm.end_date || null,
        passing_score: Number(pForm.passing_score),
      };
      let targetId: number;
      if (programModal.editing) {
        const res = await apiFetch(`/programs/${programModal.editing.id}`, { method: 'PUT', body: payload });
        toast.push('success', res.message || 'Program diperbarui.');
        targetId = programModal.editing.id;
      } else {
        const res = await apiFetch('/programs', { method: 'POST', body: payload });
        toast.push('success', res.message || 'Program baru berhasil dibuat.');
        targetId = res.data.id;
      }
      setProgramModal({ open: false, editing: null });
      const pRes = await apiFetch('/programs');
      setPrograms(pRes.data || []);
      await selectProgram(targetId);
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  const createCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProgram) return;
    setSaving(true);
    try {
      const res = await apiFetch(`/programs/${selectedProgram.id}/courses`, {
        method: 'POST',
        body: { ...cForm, estimated_hours: Number(cForm.estimated_hours) },
      });
      toast.push('success', res.message);
      setCourseModal(false);
      setCForm({ code: '', title: '', description: '', estimated_hours: 6, status: 'published' });
      await selectProgram(selectedProgram.id);
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  const createClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProgram) return;
    setSaving(true);
    try {
      const res = await apiFetch(`/programs/${selectedProgram.id}/classes`, {
        method: 'POST',
        body: {
          ...clsForm,
          course_id: clsForm.course_id ? Number(clsForm.course_id) : null,
          assessor_id: clsForm.assessor_id ? Number(clsForm.assessor_id) : null,
          start_date: clsForm.start_date || null,
          end_date: clsForm.end_date || null,
          capacity: Number(clsForm.capacity),
        },
      });
      toast.push('success', res.message);
      setClassModal(false);
      setClsForm({ code: '', name: '', course_id: '', schedule_info: 'Selasa & Kamis, 14:00–16:00 WIB', start_date: '', end_date: '', capacity: 40, assessor_id: '' });
      await selectProgram(selectedProgram.id);
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  const createModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moduleModal.courseId) return;
    setSaving(true);
    try {
      const res = await apiFetch(`/courses/${moduleModal.courseId}/modules`, { method: 'POST', body: mForm });
      toast.push('success', res.message);
      setModuleModal({ open: false });
      setMForm({ title: '', description: '', unlock_rule: 'open', is_published: true });
      await selectProgram(selectedProgram.id);
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  const createLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lessonModal.moduleId) return;
    setSaving(true);
    try {
      await apiFetch(`/modules/${lessonModal.moduleId}/lessons`, {
        method: 'POST',
        body: { ...lForm, duration_minutes: Number(lForm.duration_minutes) },
      });
      toast.push('success', 'Materi ditambahkan & peserta dinotifikasi.');
      setLessonModal({ open: false });
      setLForm({ title: '', content_type: 'text', content_body: '', media_url: '', duration_minutes: 15, is_downloadable: true, is_published: true });
      await selectProgram(selectedProgram.id);
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  const uploadResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resourceModal.lessonId) return;
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('title', rForm.title);
      fd.append('resource_type', rForm.resource_type);
      fd.append('is_downloadable', rForm.is_downloadable ? '1' : '0');
      if (rForm.external_url) fd.append('external_url', rForm.external_url);
      if (rForm.file) fd.append('file', rForm.file);
      await apiFetch(`/lessons/${resourceModal.lessonId}/resources`, { method: 'POST', body: fd, isFormData: true });
      toast.push('success', 'Lampiran materi berhasil diunggah.');
      setResourceModal({ open: false });
      setRForm({ title: '', resource_type: 'pdf', external_url: '', is_downloadable: true, file: null });
      await selectProgram(selectedProgram.id);
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  const createAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignmentModal.courseId) return;
    setSaving(true);
    try {
      const res = await apiFetch('/assignments', {
        method: 'POST',
        body: {
          ...asgForm,
          course_id: assignmentModal.courseId,
          due_date: asgForm.due_date || null,
          max_score: Number(asgForm.max_score),
        },
      });
      toast.push('success', res.message);
      setAssignmentModal({ open: false });
      setAsgForm({ title: '', instructions: '', due_date: '', max_score: 100, allow_file_upload: true });
      if (selectedProgram) await selectProgram(selectedProgram.id);
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  const enrollLearner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProgram) return;
    setSaving(true);
    try {
      await apiFetch(`/programs/${selectedProgram.id}/enroll`, {
        method: 'POST',
        body: {
          user_id: Number(eForm.user_id),
          class_id: eForm.class_id ? Number(eForm.class_id) : null,
          assessor_id: eForm.assessor_id ? Number(eForm.assessor_id) : null,
        },
      });
      toast.push('success', 'Peserta berhasil didaftarkan ke program.');
      setEnrollModal(false);
      setEForm({ user_id: '', class_id: '', assessor_id: '' });
      await selectProgram(selectedProgram.id);
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  const typeIcon = (t: string) => {
    if (t === 'video') return <Video className="w-3.5 h-3.5 text-rose-500" />;
    if (t === 'external_link') return <Link2 className="w-3.5 h-3.5 text-sky-500" />;
    if (t === 'interactive') return <FileCode2 className="w-3.5 h-3.5 text-indigo-500" />;
    if (t === 'image') return <ImageIcon className="w-3.5 h-3.5 text-emerald-500" />;
    return <FileText className="w-3.5 h-3.5 text-blue-600" />;
  };

  const asesiList = users.filter((u) => u.role?.code === 'ASESI');
  const asesorList = users.filter((u) => u.role?.code === 'ASESOR');

  return (
    <div className="space-y-5 animate-page-in">
      <PageHeader
        eyebrow="Learning Management System"
        title="Program, Kursus, Kelas & Materi"
        description="Kelola struktur kurikulum SEAQIL, kelas terjadwal, modul multimedia, lampiran, tugas, dan progres peserta."
        actions={
          <button
            type="button"
            onClick={openCreateProgram}
            className="btn-sheen h-9 px-4 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" /> Buat Program
          </button>
        }
      />

      {loading && !programs.length ? (
        <LoadingScreen />
      ) : (
        <div className="grid lg:grid-cols-12 gap-5">
          {/* Program Selector */}
          <div className="lg:col-span-4 space-y-2.5">
            {programs.map((p) => {
              const active = selectedProgram?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => selectProgram(p.id)}
                  className={`w-full text-left rounded-2xl border p-4 transition-all duration-200 ${
                    active
                      ? 'bg-gradient-to-br from-[#0B1F3B] to-[#1D3580] text-white border-[#0B1F3B] shadow-[0_12px_28px_-12px_rgba(11,31,59,0.45)]'
                      : 'bg-white dark:bg-[#0C162E] border-slate-200/80 dark:border-slate-800 hover:border-indigo-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[10.5px] font-mono font-bold px-2 py-0.5 rounded-md ${active ? 'bg-white/15 text-sky-200' : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-sky-300'}`}>
                      {p.code}
                    </span>
                    <span className={`text-[11px] font-medium ${active ? 'text-blue-200' : 'text-slate-400'}`}>{p.language}</span>
                  </div>
                  <div className="text-sm font-bold mt-2 line-clamp-2 leading-snug">{p.title}</div>
                  <div className={`mt-3 pt-2.5 border-t flex items-center justify-between text-[11px] ${active ? 'border-white/10 text-blue-200' : 'border-slate-100 dark:border-slate-800 text-slate-500'}`}>
                    <span>{p.courses_count} kursus • {p.classes_count} kelas • {p.enrollments_count} peserta</span>
                    <ChevronRight className="w-4 h-4 shrink-0" />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Program Studio */}
          <div className="lg:col-span-8 space-y-4">
            {selectedProgram && (
              <>
                <Card>
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-indigo-600 dark:text-sky-400">{selectedProgram.code}</span>
                        <StatusBadge status={selectedProgram.status} />
                        <span className="text-[11px] text-slate-400">{selectedProgram.language} • {selectedProgram.level} • KKM {selectedProgram.passing_score}</span>
                      </div>
                      <h2 className="text-lg font-bold text-[#0B1F3B] dark:text-white mt-1.5 leading-snug">{selectedProgram.title}</h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">{selectedProgram.description}</p>
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditProgram(selectedProgram)}
                        title="Edit Program"
                        className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-indigo-400 transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Edit
                      </button>
                      <button type="button" onClick={() => setCourseModal(true)} className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-indigo-400 transition-colors">
                        <Layers className="w-3.5 h-3.5" /> + Kursus
                      </button>
                      <button type="button" onClick={() => setClassModal(true)} className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-indigo-400 transition-colors">
                        <CalendarPlus className="w-3.5 h-3.5" /> + Kelas
                      </button>
                      <button type="button" onClick={() => setEnrollModal(true)} className="btn-sheen h-9 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm">
                        <Users className="w-3.5 h-3.5" /> Daftar Peserta
                      </button>
                    </div>
                  </div>

                  {selectedProgram.classes?.length > 0 && (
                    <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
                      {selectedProgram.classes.map((cls: any) => (
                        <div key={cls.id} className="rounded-xl bg-slate-50 dark:bg-[#091229] border border-slate-200/70 dark:border-slate-800 px-3 py-1.5 text-[11px] flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          <strong className="text-[#0B1F3B] dark:text-white">{cls.name}</strong>
                          <span className="text-slate-400">• {cls.schedule_info || 'Jadwal fleksibel'}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                {/* Courses, Modules & Lessons */}
                <div className="space-y-4">
                  {(selectedProgram.courses || []).map((course: any) => (
                    <Card key={course.id}>
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-3 border-b border-slate-100 dark:border-slate-800">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                            <BookOpen className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-[#0B1F3B] dark:text-white truncate">{course.title}</div>
                            <div className="text-[11px] text-slate-400">{course.code} • {course.estimated_hours} jam • {course.assignments?.length || 0} tugas</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setAssignmentModal({ open: true, courseId: course.id, courseTitle: course.title })}
                            className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11.5px] font-semibold text-slate-600 dark:text-slate-300 hover:border-indigo-400 inline-flex items-center gap-1"
                          >
                            <FilePlus2 className="w-3.5 h-3.5" /> + Tugas
                          </button>
                          <button
                            type="button"
                            onClick={() => setModuleModal({ open: true, courseId: course.id, courseTitle: course.title })}
                            className="h-8 px-2.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 text-[11.5px] font-semibold text-indigo-700 dark:text-sky-300 hover:bg-indigo-100 inline-flex items-center gap-1"
                          >
                            <FolderPlus className="w-3.5 h-3.5" /> + Modul
                          </button>
                        </div>
                      </div>

                      <div className="space-y-3">
                        {(course.modules || []).length === 0 ? (
                          <div className="text-xs text-slate-400 text-center py-6 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                            Belum ada modul pada kursus ini. Klik <strong>+ Modul</strong> untuk memulai.
                          </div>
                        ) : (
                          course.modules.map((mod: any) => (
                            <div key={mod.id} className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-3.5 bg-slate-50/50 dark:bg-[#091229]">
                              <div className="flex items-center justify-between gap-2 mb-2.5">
                                <div>
                                  <div className="text-xs font-bold text-[#0B1F3B] dark:text-white">{mod.title}</div>
                                  {mod.description && <div className="text-[11px] text-slate-400">{mod.description}</div>}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setLessonModal({ open: true, moduleId: mod.id, moduleTitle: mod.title })}
                                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#0C162E] border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-indigo-600 dark:text-sky-400 hover:border-indigo-400 shrink-0"
                                >
                                  + Tambah Materi
                                </button>
                              </div>
                              <div className="space-y-1.5">
                                {(mod.lessons || []).map((les: any) => (
                                  <div key={les.id} className="flex items-center justify-between gap-2 rounded-lg bg-white dark:bg-[#0C162E] border border-slate-200/60 dark:border-slate-800 px-3 py-2 text-xs">
                                    <span className="flex items-center gap-2 min-w-0">
                                      {typeIcon(les.content_type)}
                                      <span className="truncate font-medium text-slate-700 dark:text-slate-200">{les.title}</span>
                                      {les.resources?.length > 0 && (
                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-600 font-semibold shrink-0">
                                          {les.resources.length} berkas
                                        </span>
                                      )}
                                    </span>
                                    <div className="flex items-center gap-2 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => setResourceModal({ open: true, lessonId: les.id, lessonTitle: les.title })}
                                        title="Unggah Lampiran Materi"
                                        className="p-1 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/50"
                                      >
                                        <Paperclip className="w-3.5 h-3.5" />
                                      </button>
                                      <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                                        {les.content_type} • {les.duration_minutes}m
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </Card>
                  ))}
                </div>

                {/* Enrolled Learners Progress */}
                <Card>
                  <div className="flex items-center gap-2 mb-3">
                    <School className="w-4 h-4 text-indigo-600" />
                    <h3 className="text-sm font-bold text-[#0B1F3B] dark:text-white">Progres Peserta ({progressRows.length})</h3>
                  </div>
                  <div className="space-y-2">
                    {progressRows.length === 0 ? (
                      <p className="text-xs text-slate-400">Belum ada peserta terdaftar.</p>
                    ) : (
                      progressRows.map((row: any) => (
                        <div key={row.enrollment.id} className="flex items-center justify-between gap-4 text-xs py-2 border-b border-slate-100 dark:border-slate-800 last:border-0">
                          <div className="min-w-0">
                            <div className="font-semibold text-[#0B1F3B] dark:text-white">{row.enrollment.user?.name}</div>
                            <div className="text-[11px] text-slate-400">{row.enrollment.learning_class?.name || 'Kelas Umum'}</div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0 w-44">
                            <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div className="h-full bg-gradient-to-r from-[#0B1F3B] to-indigo-600 rounded-full" style={{ width: `${row.enrollment.progress_percent}%` }} />
                            </div>
                            <span className="font-bold tabular-nums w-10 text-right">{row.enrollment.progress_percent}%</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </Card>
              </>
            )}
          </div>
        </div>
      )}

      {/* ================= MODAL 1: BUAT / EDIT PROGRAM ================= */}
      <Modal
        open={programModal.open}
        onClose={() => setProgramModal({ open: false, editing: null })}
        title={programModal.editing ? 'Edit Program Pembelajaran' : 'Buat Program Pembelajaran Baru'}
        subtitle="Tentukan identitas program, bahasa target, standar kelulusan (KKM), dan kebijakan validasi."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={saveProgram} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3.5">
            <FormField label="Kode Program" required hint="Unik, mis. GER-CEFR-26">
              <input
                required
                disabled={Boolean(programModal.editing)}
                value={pForm.code}
                onChange={(e) => setPForm({ ...pForm, code: e.target.value.toUpperCase() })}
                placeholder="GER-CEFR-26"
                className={`${inputClass} font-mono uppercase disabled:opacity-60`}
              />
            </FormField>
            <FormField label="Bahasa Target" required>
              <select value={pForm.language} onChange={(e) => setPForm({ ...pForm, language: e.target.value })} className={inputClass}>
                {SEAQIL_LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </FormField>
          </div>

          <FormField label="Nama Program Pembelajaran" required>
            <input required value={pForm.title} onChange={(e) => setPForm({ ...pForm, title: e.target.value })} placeholder="Contoh: Metodologi Pengajaran Bahasa Jerman Komunikatif" className={inputClass} />
          </FormField>

          <FormField label="Deskripsi Ringkas" hint="Ditampilkan pada katalog program">
            <textarea rows={3} value={pForm.description} onChange={(e) => setPForm({ ...pForm, description: e.target.value })} placeholder="Tujuan pembelajaran, target peserta, dan capaian kompetensi..." className={textareaClass} />
          </FormField>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <FormField label="Tingkat">
              <select value={pForm.level} onChange={(e) => setPForm({ ...pForm, level: e.target.value })} className={inputClass}>
                <option>Pemula</option><option>Menengah</option><option>Lanjutan</option><option>Profesional</option>
              </select>
            </FormField>
            <FormField label="Kategori">
              <input value={pForm.category} onChange={(e) => setPForm({ ...pForm, category: e.target.value })} placeholder="Pedagogi" className={inputClass} />
            </FormField>
            <FormField label="KKM (0–100)" required>
              <input type="number" min={0} max={100} required value={pForm.passing_score} onChange={(e) => setPForm({ ...pForm, passing_score: Number(e.target.value) })} className={`${inputClass} tabular-nums font-semibold`} />
            </FormField>
            <FormField label="Status">
              <select value={pForm.status} onChange={(e) => setPForm({ ...pForm, status: e.target.value })} className={inputClass}>
                <option value="published">Dipublikasi</option>
                <option value="draft">Draf</option>
                <option value="archived">Diarsipkan</option>
              </select>
            </FormField>
          </div>

          <div className="grid sm:grid-cols-2 gap-3.5">
            <FormField label="Tanggal Mulai" hint="Opsional">
              <input type="date" value={pForm.start_date} onChange={(e) => setPForm({ ...pForm, start_date: e.target.value })} className={inputClass} />
            </FormField>
            <FormField label="Tanggal Selesai" hint="Opsional">
              <input type="date" value={pForm.end_date} onChange={(e) => setPForm({ ...pForm, end_date: e.target.value })} className={inputClass} />
            </FormField>
          </div>

          <ToggleSwitch
            checked={pForm.require_validation}
            onChange={(v) => setPForm({ ...pForm, require_validation: v })}
            label="Wajib Persetujuan Validation Center"
            description="Sertifikat resmi hanya dapat diterbitkan setelah kelulusan disetujui oleh Admin."
          />

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button type="button" onClick={() => setProgramModal({ open: false, editing: null })} className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="btn-sheen h-10 px-5 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-2">
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {programModal.editing ? 'Simpan Perubahan' : 'Buat Program'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ================= MODAL 2: TAMBAH KURSUS ================= */}
      <Modal
        open={courseModal}
        onClose={() => setCourseModal(false)}
        title="Tambah Kursus ke Program"
        subtitle={selectedProgram?.title}
      >
        <form onSubmit={createCourse} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3.5">
            <FormField label="Kode Kursus" required hint="Mis. HOTS-103">
              <input required value={cForm.code} onChange={(e) => setCForm({ ...cForm, code: e.target.value.toUpperCase() })} placeholder="HOTS-103" className={`${inputClass} font-mono uppercase`} />
            </FormField>
            <FormField label="Estimasi Durasi (Jam)" required>
              <input type="number" min={1} max={200} required value={cForm.estimated_hours} onChange={(e) => setCForm({ ...cForm, estimated_hours: Number(e.target.value) })} className={`${inputClass} tabular-nums`} />
            </FormField>
          </div>
          <FormField label="Judul Kursus" required>
            <input required value={cForm.title} onChange={(e) => setCForm({ ...cForm, title: e.target.value })} placeholder="Contoh: Strategi Evaluasi Literasi Multimodal" className={inputClass} />
          </FormField>
          <FormField label="Deskripsi Kursus">
            <textarea rows={3} value={cForm.description} onChange={(e) => setCForm({ ...cForm, description: e.target.value })} placeholder="Ringkasan capaian belajar kursus..." className={textareaClass} />
          </FormField>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button type="button" onClick={() => setCourseModal(false)} className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="btn-sheen h-10 px-5 rounded-xl bg-[#0B1F3B] text-white text-xs font-semibold inline-flex items-center gap-2">
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Simpan Kursus
            </button>
          </div>
        </form>
      </Modal>

      {/* ================= MODAL 3: TAMBAH KELAS ================= */}
      <Modal
        open={classModal}
        onClose={() => setClassModal(false)}
        title="Buat Kelas Terjadwal"
        subtitle={selectedProgram?.title}
      >
        <form onSubmit={createClass} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3.5">
            <FormField label="Kode Kelas" required hint="Mis. CLS-HOTS-B">
              <input required value={clsForm.code} onChange={(e) => setClsForm({ ...clsForm, code: e.target.value.toUpperCase() })} placeholder="CLS-HOTS-B" className={`${inputClass} font-mono uppercase`} />
            </FormField>
            <FormField label="Kapasitas Peserta" required>
              <input type="number" min={1} max={500} required value={clsForm.capacity} onChange={(e) => setClsForm({ ...clsForm, capacity: Number(e.target.value) })} className={`${inputClass} tabular-nums`} />
            </FormField>
          </div>
          <FormField label="Nama Kelas" required>
            <input required value={clsForm.name} onChange={(e) => setClsForm({ ...clsForm, name: e.target.value })} placeholder="Contoh: Kelas HOTS Angkatan 2026-B" className={inputClass} />
          </FormField>
          <div className="grid sm:grid-cols-2 gap-3.5">
            <FormField label="Kursus Terkait" hint="Opsional">
              <select value={clsForm.course_id} onChange={(e) => setClsForm({ ...clsForm, course_id: e.target.value })} className={inputClass}>
                <option value="">Seluruh Kursus Program</option>
                {(selectedProgram?.courses || []).map((c: any) => <option key={c.id} value={c.id}>{c.code} — {c.title}</option>)}
              </select>
            </FormField>
            <FormField label="Asesor Pengampu" hint="Opsional">
              <select value={clsForm.assessor_id} onChange={(e) => setClsForm({ ...clsForm, assessor_id: e.target.value })} className={inputClass}>
                <option value="">-- Pilih Asesor --</option>
                {asesorList.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </FormField>
          </div>
          <FormField label="Jadwal Pertemuan">
            <input value={clsForm.schedule_info} onChange={(e) => setClsForm({ ...clsForm, schedule_info: e.target.value })} placeholder="Contoh: Senin & Rabu, 13:30–15:30 WIB" className={inputClass} />
          </FormField>
          <div className="grid sm:grid-cols-2 gap-3.5">
            <FormField label="Tanggal Mulai"><input type="date" value={clsForm.start_date} onChange={(e) => setClsForm({ ...clsForm, start_date: e.target.value })} className={inputClass} /></FormField>
            <FormField label="Tanggal Selesai"><input type="date" value={clsForm.end_date} onChange={(e) => setClsForm({ ...clsForm, end_date: e.target.value })} className={inputClass} /></FormField>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button type="button" onClick={() => setClassModal(false)} className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="btn-sheen h-10 px-5 rounded-xl bg-[#0B1F3B] text-white text-xs font-semibold inline-flex items-center gap-2">
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Buat Kelas
            </button>
          </div>
        </form>
      </Modal>

      {/* ================= MODAL 4: TAMBAH MODUL (Menggantikan window.prompt!) ================= */}
      <Modal
        open={moduleModal.open}
        onClose={() => setModuleModal({ open: false })}
        title="Tambah Modul Pembelajaran"
        subtitle={moduleModal.courseTitle}
      >
        <form onSubmit={createModule} className="space-y-4">
          <FormField label="Judul Modul" required>
            <input required value={mForm.title} onChange={(e) => setMForm({ ...mForm, title: e.target.value })} placeholder="Contoh: Modul 3: Perancangan Rubrik Analitik" className={inputClass} />
          </FormField>
          <FormField label="Deskripsi Singkat">
            <textarea rows={2} value={mForm.description} onChange={(e) => setMForm({ ...mForm, description: e.target.value })} placeholder="Ringkasan topik yang dibahas dalam modul ini..." className={textareaClass} />
          </FormField>
          <FormField label="Aturan Urutan Akses">
            <select value={mForm.unlock_rule} onChange={(e) => setMForm({ ...mForm, unlock_rule: e.target.value })} className={inputClass}>
              <option value="open">Terbuka (Dapat diakses langsung)</option>
              <option value="sequential">Berurutan (Selesaikan modul sebelumnya dulu)</option>
            </select>
          </FormField>
          <ToggleSwitch checked={mForm.is_published} onChange={(v) => setMForm({ ...mForm, is_published: v })} label="Publikasikan Modul Langsung" description="Tampilkan modul segera kepada peserta terdaftar." />
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button type="button" onClick={() => setModuleModal({ open: false })} className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="btn-sheen h-10 px-5 rounded-xl bg-[#0B1F3B] text-white text-xs font-semibold inline-flex items-center gap-2">
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Simpan Modul
            </button>
          </div>
        </form>
      </Modal>

      {/* ================= MODAL 5: TAMBAH MATERI (7-Type Visual Selector) ================= */}
      <Modal
        open={lessonModal.open}
        onClose={() => setLessonModal({ open: false })}
        title="Tambah Materi Pembelajaran"
        subtitle={lessonModal.moduleTitle}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={createLesson} className="space-y-4">
          <FormField label="Jenis Materi" required>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
              {LESSON_TYPES.map((lt) => {
                const active = lForm.content_type === lt.key;
                return (
                  <button
                    key={lt.key}
                    type="button"
                    onClick={() => setLForm({ ...lForm, content_type: lt.key })}
                    className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border text-[11px] font-semibold transition-all ${
                      active
                        ? 'bg-[#0B1F3B] text-white border-[#0B1F3B] shadow-sm'
                        : 'bg-slate-50 dark:bg-[#091229] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-400'
                    }`}
                  >
                    {lt.icon}
                    <span>{lt.label}</span>
                  </button>
                );
              })}
            </div>
          </FormField>

          <div className="grid sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <FormField label="Judul Materi" required>
                <input required value={lForm.title} onChange={(e) => setLForm({ ...lForm, title: e.target.value })} placeholder="Contoh: Strategi Scaffolding Membaca Kritis" className={inputClass} />
              </FormField>
            </div>
            <FormField label="Durasi (Menit)" required>
              <input type="number" min={1} max={240} required value={lForm.duration_minutes} onChange={(e) => setLForm({ ...lForm, duration_minutes: Number(e.target.value) })} className={`${inputClass} tabular-nums`} />
            </FormField>
          </div>

          {lForm.content_type !== 'text' && (
            <FormField label="Tautan Media / Embed Video / URL Dokumen" hint="HTTPS URL">
              <input value={lForm.media_url} onChange={(e) => setLForm({ ...lForm, media_url: e.target.value })} placeholder="https://..." className={inputClass} />
            </FormField>
          )}

          <FormField label="Konten / Pengantar Materi">
            <textarea rows={4} value={lForm.content_body} onChange={(e) => setLForm({ ...lForm, content_body: e.target.value })} placeholder="Tuliskan materi bacaan, ringkasan video, atau panduan belajar peserta..." className={textareaClass} />
          </FormField>

          <ToggleSwitch checked={lForm.is_downloadable} onChange={(v) => setLForm({ ...lForm, is_downloadable: v })} label="Izinkan Unduhan Materi" description="Peserta dapat mengunduh berkas lampiran dari materi ini." />

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button type="button" onClick={() => setLessonModal({ open: false })} className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="btn-sheen h-10 px-5 rounded-xl bg-[#0B1F3B] text-white text-xs font-semibold inline-flex items-center gap-2">
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Simpan Materi
            </button>
          </div>
        </form>
      </Modal>

      {/* ================= MODAL 6: UNGGAH LAMPIRAN MATERI ================= */}
      <Modal
        open={resourceModal.open}
        onClose={() => setResourceModal({ open: false })}
        title="Unggah Lampiran Materi"
        subtitle={resourceModal.lessonTitle}
      >
        <form onSubmit={uploadResource} className="space-y-4">
          <FormField label="Nama Lampiran" required>
            <input required value={rForm.title} onChange={(e) => setRForm({ ...rForm, title: e.target.value })} placeholder="Contoh: Modul PDF Panduan HOTS" className={inputClass} />
          </FormField>
          <FormField label="Tipe Sumber">
            <select value={rForm.resource_type} onChange={(e) => setRForm({ ...rForm, resource_type: e.target.value })} className={inputClass}>
              <option value="pdf">PDF</option><option value="document">Dokumen (DOCX/PPTX)</option><option value="image">Gambar</option><option value="video">Video</option><option value="link">Tautan Eksternal</option>
            </select>
          </FormField>
          <FormField label="Pilih Berkas" hint="Maks 20 MB">
            <input type="file" onChange={(e) => setRForm({ ...rForm, file: e.target.files?.[0] || null })} className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100" />
          </FormField>
          <FormField label="Atau Tautan Eksternal" hint="Opsional">
            <input type="url" value={rForm.external_url} onChange={(e) => setRForm({ ...rForm, external_url: e.target.value })} placeholder="https://..." className={inputClass} />
          </FormField>
          <ToggleSwitch checked={rForm.is_downloadable} onChange={(v) => setRForm({ ...rForm, is_downloadable: v })} label="Izinkan Peserta Mengunduh" />
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button type="button" onClick={() => setResourceModal({ open: false })} className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="btn-sheen h-10 px-5 rounded-xl bg-[#0B1F3B] text-white text-xs font-semibold inline-flex items-center gap-2">
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Unggah Lampiran
            </button>
          </div>
        </form>
      </Modal>

      {/* ================= MODAL 7: TAMBAH TUGAS ================= */}
      <Modal
        open={assignmentModal.open}
        onClose={() => setAssignmentModal({ open: false })}
        title="Buat Tugas Kursus"
        subtitle={assignmentModal.courseTitle}
      >
        <form onSubmit={createAssignment} className="space-y-4">
          <FormField label="Judul Tugas" required>
            <input required value={asgForm.title} onChange={(e) => setAsgForm({ ...asgForm, title: e.target.value })} placeholder="Contoh: Analisis Teks Multimodal & Rubrik" className={inputClass} />
          </FormField>
          <div className="grid sm:grid-cols-2 gap-3.5">
            <FormField label="Tenggat Pengumpulan" hint="Opsional">
              <input type="datetime-local" value={asgForm.due_date} onChange={(e) => setAsgForm({ ...asgForm, due_date: e.target.value })} className={inputClass} />
            </FormField>
            <FormField label="Skor Maksimal" required>
              <input type="number" min={1} max={100} required value={asgForm.max_score} onChange={(e) => setAsgForm({ ...asgForm, max_score: Number(e.target.value) })} className={`${inputClass} tabular-nums`} />
            </FormField>
          </div>
          <FormField label="Instruksi Pengerjaan" required>
            <textarea required rows={4} value={asgForm.instructions} onChange={(e) => setAsgForm({ ...asgForm, instructions: e.target.value })} placeholder="Jelaskan kriteria tugas, format jawaban, dan rubrik penilaian..." className={textareaClass} />
          </FormField>
          <ToggleSwitch checked={asgForm.allow_file_upload} onChange={(v) => setAsgForm({ ...asgForm, allow_file_upload: v })} label="Izinkan Unggah Berkas" description="Peserta dapat melampirkan PDF, DOCX, atau gambar." />
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button type="button" onClick={() => setAssignmentModal({ open: false })} className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="btn-sheen h-10 px-5 rounded-xl bg-[#0B1F3B] text-white text-xs font-semibold inline-flex items-center gap-2">
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Terbitkan Tugas
            </button>
          </div>
        </form>
      </Modal>

      {/* ================= MODAL 8: DAFTARKAN PESERTA ================= */}
      <Modal
        open={enrollModal}
        onClose={() => setEnrollModal(false)}
        title="Daftarkan Asesi ke Program"
        subtitle={selectedProgram?.title}
      >
        <form onSubmit={enrollLearner} className="space-y-4">
          <FormField label="Pilih Peserta (Asesi)" required hint={`${asesiList.length} tersedia`}>
            <select required value={eForm.user_id} onChange={(e) => setEForm({ ...eForm, user_id: e.target.value })} className={inputClass}>
              <option value="">-- Pilih Peserta --</option>
              {asesiList.map((u) => (
                <option key={u.id} value={u.id}>{u.name} — {u.email}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Penempatan Kelas" hint="Opsional">
            <select value={eForm.class_id} onChange={(e) => setEForm({ ...eForm, class_id: e.target.value })} className={inputClass}>
              <option value="">Kelas Umum Program</option>
              {(selectedProgram?.classes || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </FormField>
          <FormField label="Tugaskan Asesor Pembimbing" hint="Mengatur hak penilaian asesor">
            <select value={eForm.assessor_id} onChange={(e) => setEForm({ ...eForm, assessor_id: e.target.value })} className={inputClass}>
              <option value="">Ikuti Asesor Kelas / Otomatis</option>
              {asesorList.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </FormField>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button type="button" onClick={() => setEnrollModal(false)} className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="btn-sheen h-10 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5">
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              Daftarkan Sekarang
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
