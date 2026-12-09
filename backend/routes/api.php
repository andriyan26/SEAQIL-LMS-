<?php

use App\Http\Controllers\Api\V1\AiAssistantController;
use App\Http\Controllers\Api\V1\AssessmentController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\CertificateController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\ExamController;
use App\Http\Controllers\Api\V1\ExamSessionController;
use App\Http\Controllers\Api\V1\ExamTokenController;
use App\Http\Controllers\Api\V1\ModuleLessonController;
use App\Http\Controllers\Api\V1\NotificationController;
use App\Http\Controllers\Api\V1\ProgramController;
use App\Http\Controllers\Api\V1\ReportController;
use App\Http\Controllers\Api\V1\SecurityController;
use App\Http\Controllers\Api\V1\SystemController;
use App\Http\Controllers\Api\V1\UserController;
use App\Http\Controllers\Api\V1\ValidationController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    // Public Health & Config
    Route::get('/health', fn () => response()->json([
        'status' => 'ok',
        'service' => 'SEAQIL API',
        'organization' => 'SEAMEO QITEP in Language',
        'timestamp' => now()->toIso8601String(),
    ]));
    Route::get('/system/public', [SystemController::class, 'publicConfig']);
    Route::get('/certificates/verify/{code}', [CertificateController::class, 'verifyPublic']);

    // Public Authentication & Verification Endpoints (Rate Limited)
    Route::prefix('auth')->middleware('throttle:auth')->group(function () {
        Route::post('/login', [AuthController::class, 'login']);
        Route::post('/verify-challenge', [AuthController::class, 'verifyChallenge']);
        Route::post('/resend-otp', [AuthController::class, 'resendOtp']);
        Route::post('/verify-email', [AuthController::class, 'verifyEmail']);
        Route::post('/resend-verification', [AuthController::class, 'resendVerification']);
        Route::post('/forgot-password', [AuthController::class, 'forgotPassword']);
        Route::post('/reset-password', [AuthController::class, 'resetPassword']);
    });

    // Authenticated & Active Account Routes
    Route::middleware(['auth:sanctum', 'account.active'])->group(function () {
        // Session & Account Self-Service
        Route::get('/auth/me', [AuthController::class, 'me']);
        Route::post('/auth/logout', [AuthController::class, 'logout']);
        Route::post('/auth/logout-all', [AuthController::class, 'logoutAll']);

        Route::prefix('security')->group(function () {
            Route::get('/sessions', [SecurityController::class, 'sessions']);
            Route::delete('/sessions/{sessionId}', [SecurityController::class, 'revokeSession']);
            Route::get('/login-history', [SecurityController::class, 'loginHistory']);
            Route::put('/profile', [SecurityController::class, 'updateProfile']);
            Route::put('/password', [SecurityController::class, 'changePassword']);
            Route::post('/2fa/setup', [SecurityController::class, 'setupTwoFactor']);
            Route::post('/2fa/confirm', [SecurityController::class, 'confirmTwoFactor']);
            Route::post('/2fa/disable', [SecurityController::class, 'disableTwoFactor']);
            Route::post('/otp/toggle', [SecurityController::class, 'toggleOtp']);
        });

        // Role Dashboards (Strict Backend RBAC)
        Route::get('/dashboard/admin', [DashboardController::class, 'admin'])->middleware('role:ADMIN');
        Route::get('/dashboard/asesor', [DashboardController::class, 'asesor'])->middleware('role:ASESOR,ADMIN');
        Route::get('/dashboard/asesi', [DashboardController::class, 'asesi'])->middleware('role:ASESI,ADMIN');

        // Notifications (All roles)
        Route::get('/notifications', [NotificationController::class, 'index']);
        Route::post('/notifications/{id}/read', [NotificationController::class, 'markRead']);
        Route::post('/notifications/read-all', [NotificationController::class, 'markAllRead']);

        // LMS: Programs, Courses, Classes, Lessons, Progress, Assignments
        Route::get('/programs', [ProgramController::class, 'index']);
        Route::get('/programs/{id}', [ProgramController::class, 'show']);
        Route::post('/programs/{id}/enroll', [ProgramController::class, 'enroll']);
        Route::post('/lessons/{lessonId}/progress', [ModuleLessonController::class, 'trackLessonProgress']);
        Route::get('/resources/{resourceId}/download', [ModuleLessonController::class, 'downloadResource']);
        Route::get('/assignments', [ModuleLessonController::class, 'assignments']);
        Route::post('/assignments/{assignmentId}/submit', [ModuleLessonController::class, 'submitAssignment']);

        // Examinations (Participant + Shared Read)
        Route::get('/exams', [ExamController::class, 'index']);
        Route::get('/exams/{id}', [ExamController::class, 'show'])->middleware('role:ADMIN,ASESOR');
        Route::get('/exam-sessions/my', [ExamSessionController::class, 'mySessions']);
        Route::post('/exams/{examId}/start', [ExamSessionController::class, 'start']);
        Route::get('/exam-sessions/{sessionId}', [ExamSessionController::class, 'show']);
        Route::post('/exam-sessions/{sessionId}/autosave', [ExamSessionController::class, 'autosave'])->middleware('throttle:autosave');
        Route::post('/exam-sessions/{sessionId}/upload', [ExamSessionController::class, 'uploadAnswerFile']);
        Route::post('/exam-sessions/{sessionId}/submit', [ExamSessionController::class, 'submit']);
        Route::post('/exam-sessions/{sessionId}/activity', [ExamSessionController::class, 'recordActivity']);

        // SEAQIL AI Assistant & RAG
        Route::prefix('ai')->group(function () {
            Route::get('/status', [AiAssistantController::class, 'status']);
            Route::get('/conversations', [AiAssistantController::class, 'conversations']);
            Route::post('/chat', [AiAssistantController::class, 'chat'])->middleware('throttle:ai');
            Route::get('/documents', [AiAssistantController::class, 'documents']);
            Route::post('/documents', [AiAssistantController::class, 'storeDocument'])->middleware('role:ADMIN,ASESOR');
            Route::delete('/documents/{id}', [AiAssistantController::class, 'deleteDocument'])->middleware('role:ADMIN');
            Route::get('/usage-logs', [AiAssistantController::class, 'usageLogs'])->middleware('role:ADMIN');
        });

        // Certificates (Read / Printable for authorized owner or Admin)
        Route::get('/certificates', [CertificateController::class, 'index']);
        Route::get('/certificates/{id}/printable', [CertificateController::class, 'downloadPrintable']);

        // Assessor & Admin Assessment Routes
        Route::middleware('role:ASESOR,ADMIN')->group(function () {
            Route::get('/assessments', [AssessmentController::class, 'index']);
            Route::get('/assessments/participants', [AssessmentController::class, 'assignedParticipants']);
            Route::get('/assessments/rubrics', [AssessmentController::class, 'rubrics']);
            Route::get('/assessments/{id}', [AssessmentController::class, 'show']);
            Route::post('/assessments/{id}/grade', [AssessmentController::class, 'grade']);
            Route::post('/submissions/{submissionId}/grade', [AssessmentController::class, 'gradeSubmission']);
            Route::get('/monitoring/live', [ExamSessionController::class, 'liveMonitoring']);
        });

        // ADMIN-ONLY Management Routes
        Route::middleware('role:ADMIN')->group(function () {
            // User Management
            Route::get('/users', [UserController::class, 'index']);
            Route::get('/users/roles', [UserController::class, 'roles']);
            Route::get('/users/export/csv', [UserController::class, 'exportCsv']);
            Route::post('/users/import/csv', [UserController::class, 'importCsv']);
            Route::post('/users', [UserController::class, 'store']);
            Route::get('/users/{id}', [UserController::class, 'show']);
            Route::put('/users/{id}', [UserController::class, 'update']);
            Route::post('/users/{id}/verify', [UserController::class, 'verifyAccount']);
            Route::delete('/users/{id}', [UserController::class, 'destroy']);

            // Program, Course, Class, Module, Lesson, Resource, Assignment Management
            Route::post('/programs', [ProgramController::class, 'store']);
            Route::put('/programs/{id}', [ProgramController::class, 'update']);
            Route::get('/programs/{id}/progress-overview', [ProgramController::class, 'learnerProgressOverview']);
            Route::post('/programs/{programId}/courses', [ProgramController::class, 'storeCourse']);
            Route::post('/programs/{programId}/classes', [ProgramController::class, 'storeClass']);
            Route::post('/courses/{courseId}/modules', [ModuleLessonController::class, 'storeModule']);
            Route::post('/modules/{moduleId}/lessons', [ModuleLessonController::class, 'storeLesson']);
            Route::post('/lessons/{lessonId}/resources', [ModuleLessonController::class, 'uploadResource']);
            Route::post('/assignments', [ModuleLessonController::class, 'storeAssignment']);

            // Exam, Question Bank, Token & Live Monitoring Control
            Route::post('/exams', [ExamController::class, 'store']);
            Route::put('/exams/{id}', [ExamController::class, 'update']);
            Route::get('/questions', [ExamController::class, 'questions']);
            Route::post('/questions', [ExamController::class, 'storeQuestion']);
            Route::delete('/questions/{questionId}', [ExamController::class, 'deleteQuestion']);
            Route::post('/exams/{examId}/questions/import', [ExamController::class, 'importQuestions']);
            Route::get('/exams/{examId}/questions/export', [ExamController::class, 'exportQuestions']);

            Route::get('/exam-tokens', [ExamTokenController::class, 'index']);
            Route::post('/exam-tokens', [ExamTokenController::class, 'store']);
            Route::post('/exam-tokens/{tokenId}/toggle', [ExamTokenController::class, 'toggle']);
            Route::get('/exam-tokens/{tokenId}/usages', [ExamTokenController::class, 'usages']);
            Route::post('/monitoring/sessions/{sessionId}/action', [ExamSessionController::class, 'adminAction']);

            // Validation Center
            Route::get('/validations', [ValidationController::class, 'index']);
            Route::get('/validations/{id}', [ValidationController::class, 'show']);
            Route::post('/validations/{id}/decide', [ValidationController::class, 'decide']);

            // Reports & Exports
            Route::get('/reports', [ReportController::class, 'generate']);
            Route::get('/reports/export', [ReportController::class, 'export']);

            // Certificate Issuance
            Route::post('/certificates/check-eligibility', [CertificateController::class, 'checkEligibility']);
            Route::post('/certificates/issue', [CertificateController::class, 'issue']);

            // System Settings & Audit Logs
            Route::get('/system/settings', [SystemController::class, 'settings']);
            Route::put('/system/settings', [SystemController::class, 'updateSettings']);
            Route::get('/system/audit-logs', [SystemController::class, 'auditLogs']);
        });
    });
});
