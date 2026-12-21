import {
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { CareLoopApiService } from '../services/careloop-api.service';

@Component({
  selector: 'app-patient-companion',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div [class]="desktopMode() ? 'min-h-screen bg-light-background flex flex-col' : 'min-h-screen max-w-md mx-auto flex flex-col bg-light-background border-x border-light-outline-variant shadow-sm'">

      <!-- Patient Shell Header with Timeline Button, Check-In Button & Profile Menu -->
      <header class="sticky top-0 z-30 bg-white border-b border-light-outline-variant px-gutter-lg py-gutter-md">
        <div [class]="desktopMode() ? 'max-w-[1280px] mx-auto flex items-center justify-between gap-4 relative' : 'flex items-center justify-between gap-2 relative'">
          <div class="flex items-center gap-gutter-sm min-w-0">
            <div class="flex items-center justify-center w-8 h-8 rounded bg-brand-teal-tint text-brand-teal border border-light-primary-container shrink-0">
              <span class="material-symbols-outlined text-title-md">all_inclusive</span>
            </div>
            <div class="flex flex-col min-w-0">
              <span class="font-headline text-title-sm text-light-on-surface truncate">CareLoop AI Companion</span>
              <span class="font-body text-label-sm text-light-on-surface-variant truncate">
                {{ api.currentUser()?.full_name || portal()?.patient?.full_name }} • {{ portal()?.patient?.chronic_profile?.age_sex || 'OPD' }}
              </span>
            </div>
          </div>

          <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <!-- Timeline Button in Top Bar ONLY on Mobile View (Desktop View uses Left Sidebar!) -->
            <button
              *ngIf="!desktopMode()"
              type="button"
              (click)="openTimelineModal()"
              class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-brand-teal-tint text-on-brand-teal-tint border border-light-primary-container font-label text-xs cursor-pointer"
            >
              <span class="material-symbols-outlined text-sm">timeline</span>
              <span>Timeline</span>
            </button>

            <button
              type="button"
              (click)="desktopMode.set(!desktopMode())"
              class="px-2 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low font-label text-xs cursor-pointer"
            >
              {{ desktopMode() ? 'Mobile View' : 'Desktop View' }}
            </button>

            <button
              type="button"
              (click)="showProfileMenu.set(!showProfileMenu())"
              class="w-8 h-8 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center font-headline text-label-md cursor-pointer"
            >
              {{ patientInitials() }}
            </button>

            <div
              *ngIf="showProfileMenu()"
              class="absolute right-0 top-12 z-50 w-64 rounded-md bg-white border border-light-outline-variant shadow-xl p-gutter-md flex flex-col gap-gutter-sm"
            >
              <div class="pb-gutter-xs border-b border-light-outline-variant">
                <p class="font-headline text-title-sm text-light-on-surface">{{ api.currentUser()?.full_name }}</p>
                <p class="font-mono text-mono-sm text-light-on-surface-variant truncate">{{ api.currentUser()?.email }}</p>
                <span class="mt-1 inline-block px-2 py-0.5 rounded-full bg-verified-container text-on-verified-container font-label text-label-sm">
                  PATIENT PROFILE ONLY
                </span>
              </div>
              <div class="pt-1 border-t border-light-outline-variant flex flex-col gap-1">
                <span class="font-label text-[11px] text-light-on-surface-variant">Live Gemini API Key (Optional)</span>
                <div class="flex gap-1">
                  <input type="password" [(ngModel)]="runtimeGeminiKey" placeholder="AIza..." class="flex-1 px-2 py-1 rounded border border-light-outline-variant font-mono text-xs" />
                  <button type="button" (click)="saveRuntimeGeminiKey()" class="px-2 py-1 rounded bg-light-primary text-white font-label text-xs cursor-pointer">Save</button>
                </div>
                <span *ngIf="geminiKeyMsg()" class="text-[11px] text-verified font-label">{{ geminiKeyMsg() }}</span>
              </div>
              <button
                type="button"
                (click)="logout()"
                class="w-full text-left px-gutter-sm py-gutter-xs rounded bg-red-flag-container text-on-red-flag-container font-label text-label-md flex items-center gap-2 cursor-pointer"
              >
                <span class="material-symbols-outlined text-title-sm">logout</span>
                <span>Log Out</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <!-- ==================== BODY SHELL: 2-COLUMN LEFT SIDEBAR ON DESKTOP, SINGLE COLUMN ON MOBILE ==================== -->
      <div [class]="desktopMode() ? 'flex-1 max-w-[1280px] w-full mx-auto grid grid-cols-[270px_minmax(0,1fr)] gap-6 p-6 items-start' : 'flex-1 flex flex-col'">

        <!-- LEFT SECTION (DESKTOP VIEW ONLY — 3 Separate Sections Instead of Bottom Bar!) -->
        <aside *ngIf="desktopMode()" class="sticky top-[80px] flex flex-col gap-3">
          <div class="rounded-md bg-white border border-light-outline-variant p-3 shadow-sm flex flex-col gap-2">
            <span class="px-2 pt-1 font-label text-xs text-light-on-surface-variant uppercase tracking-wider">Patient Workspace</span>

            <!-- Section 1: Pre-Visit Intake -->
            <button
              type="button"
              (click)="switchTab('intake')"
              [class]="activeTab() === 'intake'
                ? 'w-full text-left p-3 rounded-md bg-brand-teal-tint border border-brand-teal flex items-start gap-3 cursor-pointer'
                : 'w-full text-left p-3 rounded-md bg-light-surface-container-lowest hover:bg-light-surface-container-low border border-light-outline-variant flex items-start gap-3 cursor-pointer'"
            >
              <span class="material-symbols-outlined text-brand-teal mt-0.5">assignment</span>
              <div class="flex flex-col">
                <span class="font-headline text-title-sm text-light-on-surface">1. Pre-Visit Intake</span>
                <span class="font-body text-xs text-light-on-surface-variant">Select doctor, voice note &amp; Rx upload</span>
              </div>
            </button>

            <!-- Section 2: My CareLoop -->
            <button
              type="button"
              (click)="switchTab('recovery')"
              [class]="activeTab() === 'recovery'
                ? 'w-full text-left p-3 rounded-md bg-brand-teal-tint border border-brand-teal flex items-start justify-between gap-2 cursor-pointer'
                : 'w-full text-left p-3 rounded-md bg-light-surface-container-lowest hover:bg-light-surface-container-low border border-light-outline-variant flex items-start justify-between gap-2 cursor-pointer'"
            >
              <div class="flex items-start gap-3">
                <span class="material-symbols-outlined text-brand-teal mt-0.5">medication</span>
                <div class="flex flex-col">
                  <span class="font-headline text-title-sm text-light-on-surface">2. My CareLoop</span>
                  <span class="font-body text-xs text-light-on-surface-variant">Verified meds, summary &amp; calendar</span>
                </div>
              </div>
              <span [class]="portal()?.locked ? 'px-2 py-0.5 rounded-full bg-follow-up-container text-on-follow-up-container font-mono text-[10px]' : 'px-2 py-0.5 rounded-full bg-verified-container text-on-verified-container font-mono text-[10px]'">
                {{ portal()?.locked ? 'Closed' : 'Active' }}
              </span>
            </button>

            <!-- Section 3: Meal & Check -->
            <button
              type="button"
              (click)="switchTab('triage')"
              [class]="activeTab() === 'triage'
                ? 'w-full text-left p-3 rounded-md bg-brand-teal-tint border border-brand-teal flex items-start justify-between gap-2 cursor-pointer'
                : 'w-full text-left p-3 rounded-md bg-light-surface-container-lowest hover:bg-light-surface-container-low border border-light-outline-variant flex items-start justify-between gap-2 cursor-pointer'"
            >
              <div class="flex items-start gap-3">
                <span class="material-symbols-outlined text-brand-teal mt-0.5">restaurant</span>
                <div class="flex flex-col">
                  <span class="font-headline text-title-sm text-light-on-surface">3. Meal &amp; Check</span>
                  <span class="font-body text-xs text-light-on-surface-variant">AI Meal Guard &amp; Symptom logger</span>
                </div>
              </div>
              <span [class]="portal()?.locked ? 'px-2 py-0.5 rounded-full bg-follow-up-container text-on-follow-up-container font-mono text-[10px]' : 'px-2 py-0.5 rounded-full bg-verified-container text-on-verified-container font-mono text-[10px]'">
                {{ portal()?.locked ? 'Closed' : 'Active' }}
              </span>
            </button>
          </div>

          <!-- Separate Visit & Recovery Timeline Card in Left Sidebar -->
          <div class="rounded-md bg-white border border-light-outline-variant p-3.5 shadow-sm flex flex-col gap-2">
            <span class="font-headline text-title-sm text-light-on-surface">Visit History</span>
            <button
              type="button"
              (click)="openTimelineModal()"
              class="w-full py-2 px-3 rounded bg-brand-teal-tint text-on-brand-teal-tint border border-light-primary-container font-label text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span class="material-symbols-outlined text-sm">timeline</span>
              <span>View Visit &amp; Recovery Timeline</span>
            </button>
          </div>
        </aside>

        <!-- MAIN CONTENT PANE -->
        <main [class]="desktopMode() ? 'flex flex-col gap-5 min-w-0' : 'flex-1 flex flex-col gap-gutter-lg p-gutter-lg pb-section'">

          <!-- Banner When Last Verified Plan Is Kept Active While New Visit Awaits Sign-Off! -->
          <div
            *ngIf="!portal()?.locked && portal()?.pending_visit as pv"
            class="rounded-md bg-brand-teal-tint/60 border border-light-primary-container p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div class="flex items-start gap-2">
              <span class="material-symbols-outlined text-brand-teal text-title-sm">sync_saved_locally</span>
              <div class="flex flex-col gap-0.5">
                <strong class="text-light-on-surface">Last Visit CareLoop Plan Kept Active</strong>
                <span class="text-light-on-surface-variant">
                  Your new consultation intake with <strong>{{ pv.doctor_name }}</strong> is awaiting doctor review &amp; sign-off. Your previous verified CareLoop plan remains active until the updated plan is approved.
                </span>
              </div>
            </div>
          </div>

          <!-- ==================== SECTION 1: PRE-VISIT INTAKE & DOCTOR SELECTION ==================== -->
          <ng-container *ngIf="activeTab() === 'intake'">
            <section class="flex flex-col gap-gutter-xs">
              <h1 class="font-headline text-headline-md text-light-on-surface">Pre-Visit Triage &amp; Upload</h1>
              <p class="font-body text-body-sm text-light-on-surface-variant">
                Choose the doctor you want to visit, record your voice symptoms directly for Gemini, and upload reports or your doctor's handwritten prescription.
              </p>
            </section>

            <!-- 1. Select Doctor & Preferred Language -->
            <article class="rounded-md bg-white border border-light-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <header class="flex items-center justify-between">
                <h2 class="font-headline text-title-sm text-light-on-surface">1. Select Doctor &amp; Language</h2>
                <span class="font-label text-label-sm text-brand-teal">Cross-Clinic History Shared</span>
              </header>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  *ngFor="let doc of availableDoctors()"
                  type="button"
                  (click)="selectedDoctorId.set(doc.id)"
                  [class]="selectedDoctorId() === doc.id
                    ? 'text-left p-3 rounded-md border-2 border-brand-teal bg-brand-teal-tint/50 flex flex-col gap-0.5 cursor-pointer'
                    : 'text-left p-3 rounded-md border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low flex flex-col gap-0.5 cursor-pointer'"
                >
                  <span class="font-headline text-xs text-light-on-surface">{{ doc.full_name }}</span>
                  <span class="font-body text-[11px] text-brand-teal">{{ doc.specialty }}</span>
                  <span class="font-mono text-[10px] text-light-on-surface-variant truncate">{{ doc.clinic_name }}</span>
                </button>
              </div>

              <div class="pt-2 border-t border-light-outline-variant flex flex-col gap-1.5">
                <span class="font-label text-xs text-light-on-surface-variant">Preferred Language</span>
                <div class="flex flex-wrap gap-gutter-sm">
                  <button
                    *ngFor="let l of languages"
                    type="button"
                    (click)="selectedLang.set(l.code)"
                    [class]="selectedLang() === l.code
                      ? 'px-gutter-md py-gutter-xs rounded-full bg-light-primary text-white font-label text-label-md cursor-pointer'
                      : 'px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-low text-light-on-surface border border-light-outline-variant font-label text-label-md cursor-pointer'"
                  >
                    {{ l.label }}
                  </button>
                </div>
              </div>
            </article>

            <!-- 2. Playable WAV Voice Note Recorder -> Sent Directly to Gemini -->
            <article class="rounded-md bg-white border border-light-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <header class="flex items-center justify-between">
                <h2 class="font-headline text-title-sm text-light-on-surface">2. Record Voice Note for Gemini</h2>
                <span
                  [class]="isRecording()
                    ? 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-flag-container text-on-red-flag-container font-mono text-xs'
                    : 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-verified-container text-on-verified-container font-label text-label-sm'"
                >
                  <span class="material-symbols-outlined text-label-md">mic</span>
                  <span>{{ isRecording() ? 'REC ' + recordingSeconds() + 's' : 'Direct Audio -> Gemini' }}</span>
                </span>
              </header>

              <button
                type="button"
                (click)="toggleAudioRecorder()"
                [class]="isRecording()
                  ? 'w-full flex items-center justify-center gap-gutter-sm py-gutter-md px-gutter-lg rounded bg-red-flag text-white font-label text-label-lg cursor-pointer'
                  : 'w-full flex items-center justify-center gap-gutter-sm py-gutter-md px-gutter-lg rounded bg-light-primary text-white hover:bg-on-brand-teal-tint font-label text-label-lg cursor-pointer'"
              >
                <span class="material-symbols-outlined text-title-md">{{ isRecording() ? 'stop_circle' : 'graphic_eq' }}</span>
                <span>
                  {{ isRecording() ? 'Stop Recording (' + recordingSeconds() + 's)' : 'Tap to Record Voice Audio (' + activeLangLabel() + ')' }}
                </span>
              </button>

              <div
                [class.hidden]="!hasRecordedAudio()"
                class="rounded-md border border-verified/40 bg-verified-container p-gutter-md flex flex-col gap-2.5"
              >
                <div class="flex items-center justify-between gap-2 text-xs font-label text-on-verified-container">
                  <span>✓ Voice Note Ready ({{ recordedAudioName() }})</span>
                  <button type="button" (click)="clearRecordedAudio()" class="text-red-flag underline shrink-0 cursor-pointer">Remove</button>
                </div>

                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    (click)="togglePlayRecordedAudio()"
                    class="inline-flex items-center gap-1 px-3 py-2 rounded bg-light-primary text-white font-label text-xs shrink-0 cursor-pointer"
                  >
                    <span class="material-symbols-outlined text-sm">{{ isPlayingAudio() ? 'pause' : 'play_arrow' }}</span>
                    <span>{{ isPlayingAudio() ? 'Pause' : 'Play' }}</span>
                  </button>
                  <audio
                    #voicePlayer
                    controls
                    preload="metadata"
                    (play)="isPlayingAudio.set(true)"
                    (pause)="isPlayingAudio.set(false)"
                    (ended)="isPlayingAudio.set(false)"
                    class="w-full h-10"
                  ></audio>
                </div>
              </div>

              <label class="text-xs text-brand-teal underline cursor-pointer self-start">
                <span>Or attach an existing voice audio file (.wav, .mp3, .m4a, .webm)</span>
                <input type="file" accept="audio/*" (change)="onAudioFileSelected($event)" class="sr-only" />
              </label>

              <p *ngIf="micError()" class="text-xs text-red-flag">{{ micError() }}</p>

              <div class="flex flex-col gap-gutter-xs pt-gutter-xs border-t border-light-outline-variant">
                <label class="font-label text-label-md text-light-on-surface-variant">Optional Written Notes</label>
                <textarea
                  rows="2"
                  [(ngModel)]="symptomsText"
                  placeholder="Optional: add written notes or leave blank when sending recorded voice audio..."
                  class="w-full rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-md font-body text-body-sm text-light-on-surface focus:bg-white focus:border-brand-teal"
                ></textarea>
              </div>
            </article>

            <!-- 3. Lab Reports, Submit Pre-Visit Intake & Display Intake Summary to Patient! -->
            <article class="rounded-md bg-white border border-light-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <header class="flex items-center justify-between">
                <h2 class="font-headline text-title-sm text-light-on-surface">3. Lab Reports &amp; Past Documents</h2>
                <span class="font-mono text-mono-sm text-light-on-surface-variant">{{ intakeFiles.length }} selected</span>
              </header>

              <label class="w-full flex items-center justify-center gap-gutter-sm py-gutter-md px-gutter-lg rounded bg-light-surface-container-low border border-dashed border-brand-teal text-on-brand-teal-tint font-label text-label-md cursor-pointer">
                <span class="material-symbols-outlined text-title-md">upload_file</span>
                <span>Attach Lab PDFs or Discharge Summaries</span>
                <input type="file" accept=".pdf,image/*" multiple (change)="onIntakeFilesSelected($event)" class="sr-only" />
              </label>

              <div *ngFor="let f of intakeFiles" class="p-2 rounded bg-light-surface-container-low text-xs font-mono flex items-center justify-between">
                <span>{{ f.name }}</span>
                <span class="text-verified">Attached</span>
              </div>

              <button
                type="button"
                [disabled]="submittingIntake()"
                (click)="submitIntake()"
                class="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded bg-light-primary text-white font-label text-label-lg hover:bg-on-brand-teal-tint cursor-pointer"
              >
                <span class="material-symbols-outlined text-title-md">send</span>
                <span>{{ submittingIntake() ? 'Synthesizing Intake with Gemini...' : 'Submit Pre-Visit Intake' }}</span>
              </button>

              <!-- Clinic Visit Check-In Directly Below Submit Pre-Visit Intake Button -->
              <button
                type="button"
                (click)="checkInDoctorId = selectedDoctorId(); showCheckInModal.set(true)"
                class="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-brand-teal-tint text-on-brand-teal-tint border border-brand-teal font-label text-label-md hover:bg-light-primary-container cursor-pointer"
              >
                <span class="material-symbols-outlined text-title-sm">how_to_reg</span>
                <span>Clinic Visit Check-In</span>
              </button>

              <p *ngIf="checkInSuccessMsg()" class="rounded bg-verified-container border border-verified/20 px-3 py-2 text-xs font-label text-on-verified-container">
                {{ checkInSuccessMsg() }}
              </p>

              <div *ngIf="intakeSuccessMsg()" class="rounded-md bg-verified-container border border-verified/20 p-gutter-md text-body-sm text-on-verified-container">
                {{ intakeSuccessMsg() }}
              </div>

              <!-- Structured Patient-Facing Pre-Visit Intake Summary Card -->
              <div
                *ngIf="displayedIntakeSummary()"
                class="rounded-md bg-white border border-light-outline-variant shadow-sm overflow-hidden flex flex-col"
              >
                <div class="bg-brand-teal-tint/40 border-b border-light-outline-variant px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <span class="material-symbols-outlined text-brand-teal text-title-sm">clinical_notes</span>
                    <span class="font-headline text-title-sm text-light-on-surface">Your Pre-Visit Intake Summary</span>
                  </div>
                  <span class="px-2.5 py-0.5 rounded-full bg-verified-container text-on-verified-container font-label text-xs">
                    Sent to {{ displayedIntakeDoctor() }} ✓
                  </span>
                </div>

                <div class="p-4 flex flex-col gap-3.5">
                  <!-- Metadata Row -->
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-3 border-b border-light-outline-variant">
                    <div class="flex flex-col gap-0.5">
                      <span class="font-label text-[11px] uppercase tracking-wider text-light-outline">Attending Doctor</span>
                      <span class="font-headline text-sm text-light-on-surface">{{ displayedIntakeDoctor() }}</span>
                    </div>
                    <div class="flex flex-col gap-0.5">
                      <span class="font-label text-[11px] uppercase tracking-wider text-light-outline">Triage Status</span>
                      <div>
                        <span
                          [class]="latestSubmittedUrgent()
                            ? 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-flag-container text-on-red-flag-container font-label text-xs'
                            : 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-teal-tint text-on-brand-teal-tint font-label text-xs'"
                        >
                          {{ latestSubmittedUrgent() ? 'Urgent Priority Review' : 'Queued for Consultation' }}
                        </span>
                      </div>
                    </div>
                  </div>

                  <!-- Reported Symptoms Section -->
                  <div class="flex flex-col gap-1.5">
                    <span class="font-label text-[11px] uppercase tracking-wider text-light-outline">Reported Symptoms</span>
                    <ul class="rounded bg-light-surface-container-low border border-light-outline-variant p-3 flex flex-col gap-1.5">
                      <li *ngFor="let pt of structuredIntakePoints()" class="flex items-start gap-2 font-body text-sm text-light-on-surface">
                        <span class="text-brand-teal font-bold mt-0.5">•</span>
                        <span>{{ pt }}</span>
                      </li>
                    </ul>
                  </div>

                  <!-- Known Medical Context Shared -->
                  <div *ngIf="patientChronicConditions().length" class="flex flex-col gap-1.5">
                    <span class="font-label text-[11px] uppercase tracking-wider text-light-outline">Medical History Shared with Doctor</span>
                    <div class="flex flex-wrap gap-1.5">
                      <span
                        *ngFor="let c of patientChronicConditions()"
                        class="px-2.5 py-0.5 rounded-full bg-light-surface-container-low border border-light-outline-variant font-label text-xs text-light-on-surface-variant"
                      >
                        {{ c }}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </article>

            <!-- 4. Snap Handwritten Prescription (Patient Can ONLY Upload Doctor's Handwritten Note!) -->
            <article class="rounded-md bg-white border border-light-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <header class="flex items-center justify-between">
                <h2 class="font-headline text-title-sm text-light-on-surface">4. Upload Doctor's Handwritten Prescription</h2>
                <span class="px-2 py-0.5 rounded-full bg-brand-teal-tint text-on-brand-teal-tint font-label text-label-sm">Handwritten Note Only</span>
              </header>
              <p class="font-body text-xs text-light-on-surface-variant">
                After your consultation, snap or upload the handwritten prescription given by your doctor. It is sent directly to your doctor for review &amp; verification before your updated CareLoop plan activates.
              </p>
              <label class="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded bg-[#0D9488] text-white font-label text-label-md cursor-pointer">
                <span class="material-symbols-outlined text-title-sm">photo_camera</span>
                <span>{{ uploadingPatientRx() ? 'Digitizing & Sending to Doctor...' : 'Upload Handwritten Prescription Photo / PDF' }}</span>
                <input type="file" accept=".pdf,image/*" (change)="onPatientRxSelected($event)" class="sr-only" />
              </label>
              <div *ngIf="patientRxMsg()" class="p-3 rounded-md bg-follow-up-container border border-follow-up/40 text-on-follow-up-container text-body-sm flex items-start gap-2">
                <span class="material-symbols-outlined text-title-sm shrink-0">notifications_active</span>
                <span>{{ patientRxMsg() }}</span>
              </div>
            </article>
          </ng-container>

          <!-- ==================== SECTION 2: MY CARELOOP ==================== -->
          <ng-container *ngIf="activeTab() === 'recovery'">
            <!-- Closed Gate ONLY for First-Time Patients with Zero Prior Verified Plans -->
            <section
              *ngIf="portal()?.locked"
              class="rounded-md bg-follow-up-container border border-follow-up/30 p-gutter-xl shadow-sm flex flex-col items-center text-center gap-gutter-md"
            >
              <div class="w-14 h-14 rounded-full bg-white border border-follow-up/30 flex items-center justify-center text-follow-up">
                <span class="material-symbols-outlined text-3xl">lock</span>
              </div>
              <h1 class="font-headline text-headline-md text-on-follow-up-container">
                My CareLoop Closed Until First Doctor Sign-Off
              </h1>
              <p class="font-body text-body-md text-on-follow-up-container max-w-md">
                {{ portal()?.message }}
              </p>
              <span
                *ngIf="portal()?.pending_patient_rx_review"
                class="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-follow-up/40 text-on-follow-up-container font-label text-xs"
              >
                <span class="material-symbols-outlined text-sm">notifications_active</span>
                <span>Doctor Notified to Review Your Handwritten Prescription</span>
              </span>
            </section>

            <!-- Active CareLoop Plan (Either Current Signed-Off Plan OR Last Visit's Verified Plan!) -->
            <ng-container *ngIf="portal() && !portal()?.locked">
              <section class="rounded-md bg-verified-container border border-verified/20 p-gutter-lg flex flex-col gap-gutter-sm">
                <div class="flex items-start justify-between gap-gutter-sm">
                  <div class="flex items-start gap-gutter-sm">
                    <span class="material-symbols-outlined text-headline-md text-on-verified-container shrink-0">verified</span>
                    <div class="flex flex-col gap-0.5">
                      <h1 class="font-headline text-title-md text-on-verified-container">
                        Verified by {{ portal()?.trust_badge?.verified_by }}
                      </h1>
                      <p class="font-body text-body-sm text-on-verified-container">
                        {{ portal()?.trust_badge?.verified_at | date:'medium' }} • Auto-Synced to Your Patient Calendar Only
                      </p>
                    </div>
                  </div>
                  <span class="font-mono text-mono-sm text-on-verified-container shrink-0">ACTIVE</span>
                </div>
                <div class="flex flex-wrap gap-2">
                  <button
                    *ngIf="portal()?.episode?.diet_rules?.workspace_sync"
                    type="button"
                    (click)="showDocsCalendarModal.set(true)"
                    class="w-full py-2.5 px-3 rounded bg-light-primary text-white font-label text-xs sm:text-label-md flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span class="material-symbols-outlined text-sm">article</span>
                    <span>Full Summary &amp; Patient Google Calendar</span>
                  </button>
                </div>
              </section>

              <!-- Spacious Verified Summary & Auto-Synced Patient Calendar Card -->
              <article
                *ngIf="portal()?.episode?.diet_rules?.workspace_sync as ws"
                class="rounded-md bg-white border border-light-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
              >
                <header class="flex items-center justify-between gap-2 pb-gutter-xs border-b border-light-outline-variant">
                  <div class="flex items-center gap-1.5">
                    <span class="material-symbols-outlined text-title-md text-brand-teal">description</span>
                    <h2 class="font-headline text-title-md text-light-on-surface">Your Verified Summary &amp; Google Calendar</h2>
                  </div>
                  <span class="px-2 py-0.5 rounded-full bg-verified-container text-on-verified-container font-label text-xs">
                    Auto-Added ✓
                  </span>
                </header>

                <div class="rounded-md bg-light-surface-container-low border border-light-outline-variant p-4 min-h-[240px] max-h-[420px] overflow-y-auto">
                  <div class="whitespace-pre-wrap break-words font-mono text-sm leading-relaxed text-light-on-surface">{{ ws.summary_preview }}</div>
                </div>

                <div class="rounded-md bg-brand-teal-tint/60 border border-light-primary-container p-3 flex flex-col gap-2">
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-headline text-xs text-on-brand-teal-tint">
                      Direct Sync Target: {{ ws.patient_calendar_email || portal()?.patient?.phone_or_email }} (Patient Calendar Only)
                    </span>
                    <span class="font-mono text-[11px] text-verified font-bold">
                      {{ (ws.calendar_events || []).length }} Blocks Synced ✓
                    </span>
                  </div>
                  <div class="flex flex-wrap gap-2">
                    <button
                      type="button"
                      [disabled]="syncingCalendar()"
                      (click)="triggerDirectCalendarSync()"
                      class="flex-1 py-2 px-3 rounded bg-light-primary text-white font-label text-xs cursor-pointer"
                    >
                      {{ syncingCalendar() ? 'Syncing to Your Google Calendar...' : 'Re-Sync Directly to My Google Calendar' }}
                    </button>
                    <button
                      *ngIf="ws.ics_bundle"
                      type="button"
                      (click)="downloadAllAsIcs(ws.ics_bundle)"
                      class="py-2 px-3 rounded bg-white border border-light-outline-variant text-light-on-surface font-label text-xs cursor-pointer"
                    >
                      Import All (.ics)
                    </button>
                  </div>
                  <p *ngIf="calendarSyncMsg()" class="text-xs text-verified font-label">{{ calendarSyncMsg() }}</p>
                </div>
              </article>

              <!-- Daily Medication Timeline -->
              <article class="rounded-md bg-white border border-light-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
                <header class="flex items-center justify-between pb-gutter-sm border-b border-light-outline-variant gap-2">
                  <div>
                    <h2 class="font-headline text-title-md text-light-on-surface">Daily Medication Timeline</h2>
                    <p class="font-body text-body-sm text-light-on-surface-variant">आज की दवाइयाँ • Resets daily at midnight (IST) &amp; logs end-of-day status</p>
                  </div>
                  <div class="flex items-center gap-2 shrink-0">
                    <span class="px-gutter-sm py-gutter-xs rounded-full bg-brand-teal-tint text-on-brand-teal-tint font-mono text-mono-sm">
                      {{ completedMedCount() }} / {{ medTimeline().length }} Done
                    </span>
                    <button
                      type="button"
                      [disabled]="loggingEod()"
                      (click)="logTodayMedEod()"
                      class="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-low hover:bg-brand-teal-tint font-label text-xs text-light-on-surface cursor-pointer"
                    >
                      {{ loggingEod() ? 'Logging...' : 'Log EOD Status' }}
                    </button>
                  </div>
                </header>
                <p *ngIf="eodLogMsg()" class="text-xs text-verified font-label">{{ eodLogMsg() }}</p>

                <div class="flex flex-col gap-gutter-sm">
                  <label
                    *ngFor="let item of medTimeline()"
                    class="flex items-start gap-gutter-md p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      [checked]="isMedChecked(item.medicine_name, item.slot)"
                      (change)="toggleMedCheck(item.medicine_name, item.slot, $event)"
                      class="mt-1 w-4 h-4 rounded-sm text-light-primary border-light-outline focus:ring-brand-teal"
                    />
                    <div class="flex-1 flex flex-col gap-0.5">
                      <div class="flex items-center justify-between gap-2">
                        <span class="font-headline text-title-sm text-light-on-surface">{{ item.medicine_name }} {{ item.dose }}</span>
                        <span class="px-2 py-0.5 rounded bg-brand-teal-tint text-on-brand-teal-tint font-mono text-mono-sm">{{ item.slot }}</span>
                      </div>
                      <span class="font-body text-body-sm text-light-on-surface-variant">{{ item.context_note }}</span>
                    </div>
                  </label>
                </div>
              </article>
            </ng-container>
          </ng-container>

          <!-- ==================== SECTION 3: MEAL & CHECK ==================== -->
          <ng-container *ngIf="activeTab() === 'triage'">
            <div *ngIf="portal()?.locked" class="rounded-md bg-follow-up-container border border-follow-up/30 p-gutter-xl text-on-follow-up-container text-body-sm text-center">
              <strong>Closed for First Visit:</strong> Meal Compliance Scanner and Symptom Logger unlock once your doctor verifies your first CareLoop recovery plan.
            </div>

            <ng-container *ngIf="portal() && !portal()?.locked">
              <article class="rounded-md bg-white border border-light-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
                <header class="flex items-center justify-between">
                  <div class="flex items-center gap-gutter-sm">
                    <span class="material-symbols-outlined text-title-md text-brand-teal">lunch_dining</span>
                    <h2 class="font-headline text-title-md text-light-on-surface">Meal Compliance Scanner</h2>
                  </div>
                  <span class="font-mono text-mono-sm text-light-on-surface-variant">Camera + AI Diet Guard</span>
                </header>

                <div class="flex flex-wrap gap-1.5">
                  <button type="button" (click)="mealNotes = '2 whole-wheat phulkas, palak moong dal, cucumber salad'" class="px-2.5 py-1 rounded-full bg-verified-container text-on-verified-container text-xs font-label cursor-pointer">Try Green Thali</button>
                  <button type="button" (click)="mealNotes = 'White rice with aloo sabzi and sweet chai with sugar'" class="px-2.5 py-1 rounded-full bg-follow-up-container text-on-follow-up-container text-xs font-label cursor-pointer">Try Amber Meal</button>
                  <button type="button" (click)="mealNotes = 'Aloo paratha with mango pickle (achar), papad, and samosa'" class="px-2.5 py-1 rounded-full bg-red-flag-container text-on-red-flag-container text-xs font-label cursor-pointer">Try Red High-Sodium Meal</button>
                </div>

                <textarea rows="2" [(ngModel)]="mealNotes" class="w-full rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-sm text-body-sm"></textarea>

                <div class="flex flex-wrap items-center gap-2">
                  <label class="px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-label-sm cursor-pointer">
                    <span>{{ mealPhoto ? mealPhoto.name : 'Optional Meal Photo' }}</span>
                    <input type="file" accept="image/*" capture="environment" (change)="onMealPhotoSelected($event)" class="sr-only" />
                  </label>
                  <button type="button" [disabled]="checkingMeal()" (click)="runMealCheck()" class="flex-1 py-2 px-4 rounded bg-light-primary text-white font-label text-label-md cursor-pointer">
                    {{ checkingMeal() ? 'Evaluating Meal...' : 'Run AI Meal Check' }}
                  </button>
                </div>

                <div
                  *ngIf="mealResult() as mr"
                  [class]="mr.recovery_log.verdict === 'RED'
                    ? 'rounded bg-red-flag-container border border-red-flag/20 p-gutter-md flex flex-col gap-2'
                    : mr.recovery_log.verdict === 'AMBER'
                      ? 'rounded bg-follow-up-container border border-follow-up/20 p-gutter-md flex flex-col gap-2'
                      : 'rounded bg-verified-container border border-verified/20 p-gutter-md flex flex-col gap-2'"
                >
                  <div class="flex items-center justify-between font-label text-label-md">
                    <span>{{ mr.recovery_log.verdict }} VERDICT</span>
                    <span *ngIf="mr.escalation_alert" class="font-mono text-xs">Clinic Escalation Sent ✓</span>
                  </div>
                  <p class="text-body-sm">{{ mr.recovery_log.ai_feedback }}</p>
                  <div *ngIf="mr.indian_dietary_swaps?.length" class="pt-1 border-t border-black/10 text-xs flex flex-col gap-1">
                    <strong>Practical Indian Swaps:</strong>
                    <span *ngFor="let sw of mr.indian_dietary_swaps">• {{ sw }}</span>
                  </div>
                </div>
              </article>

              <!-- Daily Symptom & Wound Logger WITH Optional File Attachment -->
              <article class="rounded-md bg-white border border-light-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
                <header class="flex items-center justify-between">
                  <div class="flex items-center gap-gutter-sm">
                    <span class="material-symbols-outlined text-title-md text-red-flag">monitor_heart</span>
                    <h2 class="font-headline text-title-md text-light-on-surface">Daily Symptom &amp; Wound Logger</h2>
                  </div>
                  <select [(ngModel)]="symptomLogType" class="rounded border border-light-outline-variant px-2 py-1 text-xs font-label">
                    <option value="SYMPTOM">SYMPTOM</option>
                    <option value="WOUND">WOUND</option>
                  </select>
                </header>

                <div class="flex flex-wrap gap-1.5">
                  <button type="button" (click)="symptomNotes = 'Feeling comfortable after morning walk; no dizziness or fever.'" class="px-2.5 py-1 rounded-full bg-verified-container text-on-verified-container text-xs font-label cursor-pointer">Try Normal Check-In</button>
                  <button type="button" (click)="symptomNotes = 'New chest heaviness and shortness of breath since evening'" class="px-2.5 py-1 rounded-full bg-red-flag-container text-on-red-flag-container text-xs font-label cursor-pointer">Try Red-Flag Escalation</button>
                </div>

                <textarea rows="2" [(ngModel)]="symptomNotes" placeholder="Describe symptoms or wound appearance..." class="w-full rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-sm text-body-sm"></textarea>

                <div class="flex flex-col gap-1.5">
                  <label class="w-full flex items-center justify-center gap-2 py-2 px-3 rounded border border-dashed border-brand-teal bg-light-surface-container-low text-on-brand-teal-tint font-label text-xs cursor-pointer">
                    <span class="material-symbols-outlined text-sm">attach_file</span>
                    <span>{{ symptomAttachment ? 'Attached: ' + symptomAttachment.name : 'Attach Optional Photo or Lab/Vitals File (.pdf, .jpg, .png)' }}</span>
                    <input type="file" accept=".pdf,image/*,audio/*" (change)="onSymptomFileSelected($event)" class="sr-only" />
                  </label>
                  <div *ngIf="symptomAttachment" class="flex items-center justify-between px-2.5 py-1 rounded bg-verified-container text-on-verified-container text-xs font-mono">
                    <span class="truncate">{{ symptomAttachment.name }}</span>
                    <button type="button" (click)="symptomAttachment = null" class="text-red-flag underline ml-2 cursor-pointer">Remove</button>
                  </div>
                </div>

                <button type="button" [disabled]="checkingSymptom()" (click)="runSymptomCheck()" class="w-full py-2.5 px-4 rounded bg-light-primary text-white font-label text-label-md cursor-pointer">
                  {{ checkingSymptom() ? 'Evaluating...' : 'Submit Check-In' }}
                </button>

                <div
                  *ngIf="symptomResult() as sr"
                  [class]="sr.recovery_log.verdict === 'RED'
                    ? 'rounded bg-red-flag-container border border-red-flag/20 p-gutter-md flex items-start gap-gutter-sm'
                    : 'rounded bg-verified-container border border-verified/20 p-gutter-md flex items-start gap-gutter-sm'"
                >
                  <span class="material-symbols-outlined text-title-md">{{ sr.recovery_log.verdict === 'RED' ? 'emergency' : 'check_circle' }}</span>
                  <div class="flex flex-col gap-1">
                    <span class="font-label text-label-md">{{ sr.recovery_log.verdict }} Verdict</span>
                    <p class="text-body-sm">{{ sr.recovery_log.ai_feedback }}</p>
                  </div>
                </div>
              </article>
            </ng-container>
          </ng-container>
        </main>
      </div>

      <!-- ==================== MODAL 1: PATIENT LONGITUDINAL TIMELINE (SIGNED-OFF VISITS + CHECK-INS + LOGS) ==================== -->
      <div *ngIf="showTimelineModal()" class="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3 sm:p-6">
        <div class="w-full max-w-xl rounded-md bg-white p-5 flex flex-col gap-4 max-h-[88vh] overflow-y-auto shadow-2xl">
          <div class="flex items-center justify-between border-b pb-3">
            <div class="flex flex-col">
              <span class="font-headline text-headline-md text-light-on-surface">Longitudinal History &amp; Recovery Timeline</span>
              <span class="text-xs text-light-on-surface-variant">
                Logs Pre-Visit Intakes, Clinic Visit Check-Ins, Doctor Sign-Offs, and Recovery Logs chronologically.
              </span>
            </div>
            <button type="button" (click)="showTimelineModal.set(false)" class="w-8 h-8 rounded bg-light-surface-container-low cursor-pointer">✕</button>
          </div>

          <p *ngIf="!timelineItems().length" class="text-body-sm text-light-on-surface-variant py-4 text-center">
            No intakes, clinic check-ins, sign-offs, or recovery logs recorded yet.
          </p>

          <div class="flex flex-col gap-2.5">
            <div
              *ngFor="let item of timelineItems()"
              [class]="item.verdict === 'RED' || item.verdict === 'URGENT'
                ? 'p-3.5 rounded-md border border-red-flag/30 bg-red-flag-container flex flex-col gap-1'
                : item.entry_type === 'PATIENT_INTAKE'
                  ? 'p-3.5 rounded-md border border-follow-up/40 bg-follow-up-container flex flex-col gap-1'
                  : item.entry_type === 'DOCTOR_VERIFIED_VISIT'
                    ? 'p-3.5 rounded-md border border-brand-teal/40 bg-brand-teal-tint/40 flex flex-col gap-1'
                    : 'p-3.5 rounded-md border border-verified/30 bg-verified-container flex flex-col gap-1'"
            >
              <div class="flex items-center justify-between gap-2 text-xs font-mono">
                <strong>{{ item.title }}</strong>
                <span class="shrink-0">{{ item.timestamp | date:'mediumDate' }}</span>
              </div>
              <p class="font-body text-body-sm text-light-on-surface">{{ item.summary }}</p>
              <p *ngIf="item.medications?.length" class="font-mono text-xs text-on-brand-teal-tint">
                Verified Rx: {{ item.medications.join(' • ') }}
              </p>
            </div>
          </div>
        </div>
      </div>

      <!-- ==================== MODAL 2: PATIENT CLINIC / PLAN REVIEW CHECK-IN ==================== -->
      <div *ngIf="showCheckInModal()" class="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
        <div class="w-full max-w-md rounded-md bg-white p-5 flex flex-col gap-3.5 shadow-2xl">
          <div class="flex items-center justify-between border-b pb-2">
            <span class="font-headline text-title-md text-light-on-surface">Clinic &amp; Doctor Plan Check-In</span>
            <button type="button" (click)="showCheckInModal.set(false)" class="w-8 h-8 rounded bg-light-surface-container-low cursor-pointer">✕</button>
          </div>
          <p class="text-xs text-light-on-surface-variant">
            Log your clinic arrival or CareLoop plan review with your doctor directly into Longitudinal History &amp; Recovery Logs.
          </p>

          <label class="flex flex-col gap-1 text-xs">
            <span class="font-label text-light-on-surface">Select Doctor</span>
            <select [(ngModel)]="checkInDoctorId" class="px-3 py-2 rounded border border-light-outline-variant bg-white">
              <option *ngFor="let doc of availableDoctors()" [value]="doc.id">{{ doc.full_name }} ({{ doc.specialty }})</option>
            </select>
          </label>

          <label class="flex flex-col gap-1 text-xs">
            <span class="font-label text-light-on-surface">Check-In Type</span>
            <select [(ngModel)]="checkInType" class="px-3 py-2 rounded border border-light-outline-variant bg-white">
              <option value="CLINIC_CHECKIN">Clinic Visit Arrival Check-In</option>
              <option value="PLAN_REVIEW">Doctor CareLoop Plan Review Check-In</option>
            </select>
          </label>

          <label class="flex flex-col gap-1 text-xs">
            <span class="font-label text-light-on-surface">Check-In Note (Optional)</span>
            <textarea rows="2" [(ngModel)]="checkInNotes" placeholder="e.g. Arrived at OPD desk with recent fasting sugar report..." class="px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low"></textarea>
          </label>

          <button
            type="button"
            [disabled]="submittingCheckIn()"
            (click)="submitClinicCheckIn()"
            class="w-full py-2.5 rounded bg-light-primary text-white font-label text-label-md cursor-pointer"
          >
            {{ submittingCheckIn() ? 'Logging Check-In...' : 'Confirm & Log to Longitudinal History' }}
          </button>
          <p *ngIf="checkInSuccessMsg()" class="text-xs text-verified font-label">{{ checkInSuccessMsg() }}</p>
        </div>
      </div>

      <!-- ==================== MODAL 3: VERIFIED SUMMARY & DIRECT PATIENT GOOGLE CALENDAR ==================== -->
      <div *ngIf="showDocsCalendarModal()" class="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3 sm:p-6">
        <div class="w-full max-w-2xl rounded-md bg-white p-5 flex flex-col gap-4 max-h-[92vh] overflow-y-auto shadow-2xl">
          <div class="shrink-0 flex items-center justify-between border-b pb-3">
            <div class="flex flex-col">
              <span class="font-headline text-headline-md text-light-on-surface">Your Verified Summary &amp; Google Calendar</span>
              <span class="text-xs text-verified font-label">
                Auto-Synced Directly to Your Patient Calendar Only ({{ portal()?.patient?.phone_or_email }})
              </span>
            </div>
            <button type="button" (click)="showDocsCalendarModal.set(false)" class="w-8 h-8 rounded bg-light-surface-container-low cursor-pointer">✕</button>
          </div>

          <div class="shrink-0 flex flex-col gap-1.5">
            <span class="font-headline text-title-sm text-light-on-surface">Doctor-Verified Clinical Summary (Google Docs)</span>
            <div class="rounded-md bg-light-surface-container-low border border-light-outline-variant p-4 min-h-[260px] max-h-[420px] overflow-y-auto">
              <div class="whitespace-pre-wrap break-words font-mono text-sm leading-relaxed text-light-on-surface">{{ portal()?.episode?.diet_rules?.workspace_sync?.summary_preview }}</div>
            </div>
          </div>

          <div class="shrink-0 rounded-md border border-light-primary-container bg-brand-teal-tint/50 p-3.5 flex flex-col gap-2">
            <span class="font-headline text-title-sm text-on-brand-teal-tint">
              Automatic Patient Google Calendar Sync (No Manual Event Adding Required)
            </span>
            <div class="flex flex-col sm:flex-row gap-2">
              <input
                type="password"
                [(ngModel)]="patientCalendarOAuthToken"
                placeholder="Optional: Paste Patient Google OAuth Access Token (calendar.events)"
                class="flex-1 px-3 py-1.5 rounded border border-light-outline-variant bg-white font-mono text-xs"
              />
              <button
                type="button"
                [disabled]="syncingCalendar()"
                (click)="triggerDirectCalendarSync()"
                class="px-4 py-1.5 rounded bg-light-primary text-white font-label text-xs shrink-0 cursor-pointer"
              >
                {{ syncingCalendar() ? 'Pushing...' : 'Auto-Push All to My Calendar' }}
              </button>
            </div>
            <p *ngIf="calendarSyncMsg()" class="text-xs text-verified font-label">{{ calendarSyncMsg() }}</p>
          </div>

          <div class="shrink-0 flex flex-col gap-2">
            <span class="font-headline text-title-sm text-light-on-surface">Auto-Synced Patient Calendar Blocks</span>
            <div *ngFor="let ev of portal()?.episode?.diet_rules?.workspace_sync?.calendar_events || []" class="p-3 rounded border border-light-outline-variant bg-light-surface-container-lowest flex items-center justify-between gap-3 text-xs">
              <div class="flex-1 min-w-0 flex flex-col gap-0.5">
                <strong class="text-sm text-light-on-surface break-words">{{ ev.title }}</strong>
                <span class="font-mono text-xs text-light-on-surface-variant">{{ ev.schedule }} • {{ ev.recurrence }}</span>
              </div>
              <span class="px-2.5 py-1 rounded-full bg-verified-container text-on-verified-container font-label text-[11px] shrink-0 whitespace-nowrap">
                {{ ev.sync_status || 'Auto-Synced ✓' }}
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- BOTTOM NAVIGATION BAR — MOBILE PWA VIEW ONLY (Hidden on Desktop View!) -->
      <nav
        *ngIf="!desktopMode()"
        class="sticky bottom-0 z-30 bg-white border-t border-light-outline-variant px-gutter-lg py-gutter-sm grid grid-cols-3 gap-gutter-xs"
      >
        <button type="button" (click)="switchTab('intake')" [class]="activeTab() === 'intake' ? 'flex flex-col items-center py-1 rounded bg-brand-teal-tint text-on-brand-teal-tint cursor-pointer' : 'flex flex-col items-center py-1 text-light-on-surface-variant cursor-pointer'">
          <span class="material-symbols-outlined text-title-md">assignment</span><span class="font-label text-label-sm">Intake</span>
        </button>
        <button type="button" (click)="switchTab('recovery')" [class]="activeTab() === 'recovery' ? 'flex flex-col items-center py-1 rounded bg-brand-teal-tint text-on-brand-teal-tint cursor-pointer' : 'flex flex-col items-center py-1 text-light-on-surface-variant cursor-pointer'">
          <span class="material-symbols-outlined text-title-md">medication</span><span class="font-label text-label-sm">My CareLoop</span>
        </button>
        <button type="button" (click)="switchTab('triage')" [class]="activeTab() === 'triage' ? 'flex flex-col items-center py-1 rounded bg-brand-teal-tint text-on-brand-teal-tint cursor-pointer' : 'flex flex-col items-center py-1 text-light-on-surface-variant cursor-pointer'">
          <span class="material-symbols-outlined text-title-md">restaurant</span><span class="font-label text-label-sm">Meal &amp; Check</span>
        </button>
      </nav>
    </div>
  `
})
export class PatientCompanionComponent implements OnInit, OnDestroy {
  @ViewChild('voicePlayer') voicePlayerRef?: ElementRef<HTMLAudioElement>;

  readonly api = inject(CareLoopApiService);
  private readonly router = inject(Router);
  private readonly zone = inject(NgZone);

  readonly languages = [
    { code: 'hi', label: 'हिन्दी (Hindi)' },
    { code: 'en', label: 'English' },
    { code: 'mr', label: 'मराठी (Marathi)' },
    { code: 'ta', label: 'தமிழ் (Tamil)' },
    { code: 'kn', label: 'ಕನ್ನಡ (Kannada)' }
  ];

  readonly desktopMode = signal(typeof window !== 'undefined' && window.innerWidth >= 1024);
  readonly showProfileMenu = signal(false);
  readonly showDocsCalendarModal = signal(false);
  readonly showTimelineModal = signal(false);
  readonly showCheckInModal = signal(false);

  readonly activeTab = signal<'intake' | 'recovery' | 'triage'>('intake');
  readonly selectedLang = signal('hi');
  readonly availableDoctors = signal<any[]>([]);
  readonly selectedDoctorId = signal('doc-ananya-001');

  readonly isRecording = signal(false);
  readonly recordingSeconds = signal(0);
  readonly hasRecordedAudio = signal(false);
  readonly recordedAudioName = signal('');
  readonly isPlayingAudio = signal(false);
  readonly micError = signal('');
  readonly portal = signal<any>(null);
  readonly timelineItems = signal<any[]>([]);

  readonly submittingIntake = signal(false);
  readonly intakeSuccessMsg = signal('');
  readonly latestSubmittedSummary = signal('');
  readonly latestSubmittedDoctor = signal('');
  readonly latestSubmittedUrgent = signal(false);

  readonly uploadingPatientRx = signal(false);
  readonly patientRxMsg = signal('');

  readonly submittingCheckIn = signal(false);
  readonly loggingEod = signal(false);
  readonly eodLogMsg = signal('');
  readonly checkInSuccessMsg = signal('');
  checkInDoctorId = 'doc-ananya-001';
  checkInType: 'CLINIC_CHECKIN' | 'PLAN_REVIEW' = 'CLINIC_CHECKIN';
  checkInNotes = '';

  readonly syncingCalendar = signal(false);
  readonly calendarSyncMsg = signal('');
  patientCalendarOAuthToken = '';

  readonly checkingMeal = signal(false);
  readonly mealResult = signal<any>(null);
  readonly checkingSymptom = signal(false);
  readonly symptomResult = signal<any>(null);

  recordedAudioFile: File | null = null;
  capturedSpeechHint = '';
  runtimeGeminiKey = '';
  readonly geminiKeyMsg = signal('');
  private speechRec: any = null;
  private rawObjectUrl: string | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private recTimer: any = null;

  symptomsText = '';
  intakeFiles: File[] = [];

  mealNotes = '2 whole-wheat phulkas, palak moong dal, cucumber salad';
  mealPhoto: File | null = null;

  symptomLogType: 'SYMPTOM' | 'WOUND' = 'SYMPTOM';
  symptomNotes = '';
  symptomAttachment: File | null = null;

  readonly patientInitials = computed(() => {
    const name = this.api.currentUser()?.full_name || 'PT';
    return name
      .split(' ')
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  });

  readonly activeLangLabel = computed(
    () => this.languages.find((l) => l.code === this.selectedLang())?.label || 'English'
  );

  readonly displayedIntakeSummary = computed(
    () => this.latestSubmittedSummary() || this.portal()?.pending_visit?.intake_summary || ''
  );

  readonly displayedIntakeDoctor = computed(
    () => this.latestSubmittedDoctor() || this.portal()?.pending_visit?.doctor_name || 'Attending Doctor'
  );

  readonly structuredIntakePoints = computed<string[]>(() => {
    let raw: string = String(this.displayedIntakeSummary() || '').trim();
    if (!raw) return [];
    raw = raw.replace(/^\d{1,3}[MF]\s*\([^)]*\)\s*reports:\s*/i, '').trim();
    const parts = raw
      .split(/(?<=[.!?])\s+|\n+|;\s+/)
      .map((s: string) => s.trim())
      .filter((s: string) => s.length > 0);
    return parts.length ? parts : [raw];
  });

  readonly patientChronicConditions = computed<string[]>(() => {
    return this.portal()?.patient?.chronic_profile?.conditions || [];
  });

  readonly medTimeline = computed(() => {
    const p = this.portal();
    if (!p || p.locked) return [];
    const items: Array<{ medicine_name: string; dose: string; slot: 'MORNING' | 'AFTERNOON' | 'NIGHT'; context_note: string }> = [];
    for (const rx of p.prescriptions || []) {
      for (const m of rx.digitized_items || []) {
        const freq = String(m.frequency || '').toUpperCase();
        if (freq.includes('BD')) {
          items.push({ medicine_name: m.medicine_name, dose: m.dose, slot: 'MORNING', context_note: m.context_note });
          items.push({ medicine_name: m.medicine_name, dose: m.dose, slot: 'NIGHT', context_note: m.context_note });
        } else if (freq.includes('HS') || freq.includes('NIGHT') || freq.includes('BED')) {
          items.push({ medicine_name: m.medicine_name, dose: m.dose, slot: 'NIGHT', context_note: m.context_note });
        } else if (freq.includes('AFTERNOON') || freq.includes('LUNCH')) {
          items.push({ medicine_name: m.medicine_name, dose: m.dose, slot: 'AFTERNOON', context_note: m.context_note });
        } else {
          items.push({ medicine_name: m.medicine_name, dose: m.dose, slot: 'MORNING', context_note: m.context_note });
        }
      }
    }
    return items;
  });

  readonly completedMedCount = computed(() => {
    const checks = this.portal()?.episode?.diet_rules?.medication_checks || {};
    return this.medTimeline().filter((i) => Boolean(checks[`${i.medicine_name}|${i.slot}`])).length;
  });

  private get myEpisodeId(): string {
    return this.api.currentUser()?.episode_id || this.api.activePatientEpisodeId();
  }

  private get activePlanEpisodeId(): string {
    return this.portal()?.active_episode_id || this.portal()?.episode?.id || this.myEpisodeId;
  }

  private get pendingOrCurrentEpisodeId(): string {
    return this.portal()?.pending_visit?.episode_id || this.myEpisodeId;
  }

  ngOnInit(): void {
    const lang = this.api.currentUser()?.preferred_lang;
    if (lang) this.selectedLang.set(lang);
    this.api.listDoctors().subscribe({
      next: (res) => {
        const docs = res.doctors || [];
        this.availableDoctors.set(docs);
        if (docs.length) {
          this.selectedDoctorId.set(docs[0].id);
          this.checkInDoctorId = docs[0].id;
        }
      }
    });
    this.loadPortal(true);
  }

  ngOnDestroy(): void {
    clearInterval(this.recTimer);
    if (this.rawObjectUrl) URL.revokeObjectURL(this.rawObjectUrl);
  }

  switchTab(tab: 'intake' | 'recovery' | 'triage'): void {
    this.activeTab.set(tab);
    this.loadPortal(false);
  }

  loadPortal(isInitialLoad = false): void {
    const targetId = this.myEpisodeId || this.api.currentUser()?.uid || 'ep-rohan-001';
    this.api.getPatientRecoveryPortal(targetId).subscribe({
      next: (res) => {
        this.portal.set(res);
        if (isInitialLoad && !res.locked && !res.pending_visit) {
          this.activeTab.set('recovery');
        }
      }
    });
  }

  openTimelineModal(): void {
    this.showTimelineModal.set(true);
    this.api.getPatientTimeline().subscribe({
      next: (res) => this.timelineItems.set(res.timeline || [])
    });
  }

  submitClinicCheckIn(): void {
    this.submittingCheckIn.set(true);
    this.checkInSuccessMsg.set('');
    this.api.submitPatientCheckIn(this.checkInDoctorId, this.checkInType, this.checkInNotes).subscribe({
      next: (res) => {
        this.submittingCheckIn.set(false);
        this.timelineItems.set(res.timeline || []);
        this.checkInNotes = '';
        this.checkInSuccessMsg.set('✓ Check-In logged to Longitudinal History & Recovery Logs!');
        this.loadPortal();
      },
      error: (err) => {
        this.submittingCheckIn.set(false);
        this.checkInSuccessMsg.set(err?.error?.detail || 'Check-in failed.');
      }
    });
  }

  private encodeAudioBufferToWav(audioBuffer: AudioBuffer): Blob {
    const numChannels = 1;
    const sampleRate = audioBuffer.sampleRate;
    const channelData = audioBuffer.getChannelData(0);
    const numSamples = channelData.length;
    const buffer = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(buffer);

    const writeStr = (offset: number, str: string) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + numSamples * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * numChannels * 2, true);
    view.setUint16(32, numChannels * 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, numSamples * 2, true);

    let offset = 44;
    for (let i = 0; i < numSamples; i++) {
      const s = Math.max(-1, Math.min(1, channelData[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
    return new Blob([buffer], { type: 'audio/wav' });
  }

  private attachPlayableBlob(blob: Blob, filename: string): void {
    this.recordedAudioFile = new File([blob], filename, { type: blob.type || 'audio/wav' });
    if (this.rawObjectUrl) URL.revokeObjectURL(this.rawObjectUrl);
    this.rawObjectUrl = URL.createObjectURL(blob);
    this.recordedAudioName.set(filename);
    this.hasRecordedAudio.set(true);
    this.isPlayingAudio.set(false);

    setTimeout(() => {
      const player = this.voicePlayerRef?.nativeElement;
      if (player && this.rawObjectUrl) {
        player.src = this.rawObjectUrl;
        player.load();
      }
    }, 0);
  }

  async toggleAudioRecorder(): Promise<void> {
    this.micError.set('');
    if (this.isRecording() && this.mediaRecorder) {
      if (this.speechRec) {
        try { this.speechRec.stop(); } catch {}
      }
      this.mediaRecorder.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : 'audio/mp4';
      this.audioChunks = [];
      this.capturedSpeechHint = '';

      // Silent parallel speech listener so fallback mode also summarizes actual spoken words when GEMINI_API_KEY is unset
      const SpeechCtor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechCtor) {
        try {
          this.speechRec = new SpeechCtor();
          const langMap: Record<string, string> = { hi: 'hi-IN', mr: 'mr-IN', ta: 'ta-IN', kn: 'kn-IN', en: 'en-IN' };
          this.speechRec.lang = langMap[this.selectedLang()] || 'en-IN';
          this.speechRec.continuous = true;
          this.speechRec.interimResults = true;
          this.speechRec.onresult = (ev: any) => {
            const parts: string[] = [];
            for (let i = 0; i < ev.results.length; i++) {
              parts.push(ev.results[i][0].transcript);
            }
            this.capturedSpeechHint = parts.join(' ').trim();
          };
          this.speechRec.start();
        } catch {
          this.speechRec = null;
        }
      }

      this.mediaRecorder = new MediaRecorder(stream, { mimeType: preferredMime });
      this.mediaRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) this.audioChunks.push(ev.data);
      };
      this.mediaRecorder.onstop = async () => {
        clearInterval(this.recTimer);
        stream.getTracks().forEach((t) => t.stop());
        const rawBlob = new Blob(this.audioChunks, { type: preferredMime.split(';')[0] });

        let playableBlob = rawBlob;
        let filename = `voice_intake_${Date.now()}.webm`;
        try {
          const arrBuf = await rawBlob.arrayBuffer();
          const audioCtx = new AudioContext();
          const decoded = await audioCtx.decodeAudioData(arrBuf);
          playableBlob = this.encodeAudioBufferToWav(decoded);
          filename = `voice_intake_${Date.now()}.wav`;
          await audioCtx.close();
        } catch {
          // Keep rawBlob if decodeAudioData is unsupported
        }

        this.zone.run(() => {
          this.isRecording.set(false);
          this.attachPlayableBlob(playableBlob, filename);
        });
      };
      this.recordingSeconds.set(0);
      this.isRecording.set(true);
      this.mediaRecorder.start(250);
      this.recTimer = setInterval(() => {
        this.zone.run(() => this.recordingSeconds.update((s) => s + 1));
      }, 1000);
    } catch {
      this.micError.set('Microphone permission unavailable—you can also attach an audio file below.');
    }
  }

  togglePlayRecordedAudio(): void {
    const player = this.voicePlayerRef?.nativeElement;
    if (!player) return;
    if (player.paused) {
      player.play().catch(() => this.micError.set('Tap the audio bar to play recording.'));
    } else {
      player.pause();
    }
  }

  onAudioFileSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.attachPlayableBlob(file, file.name);
  }

  clearRecordedAudio(): void {
    const player = this.voicePlayerRef?.nativeElement;
    if (player) {
      player.pause();
      player.removeAttribute('src');
      player.load();
    }
    this.recordedAudioFile = null;
    this.capturedSpeechHint = '';
    if (this.rawObjectUrl) URL.revokeObjectURL(this.rawObjectUrl);
    this.rawObjectUrl = null;
    this.hasRecordedAudio.set(false);
    this.recordedAudioName.set('');
    this.isPlayingAudio.set(false);
  }

  onIntakeFilesSelected(event: Event): void {
    this.intakeFiles = Array.from((event.target as HTMLInputElement).files || []);
  }

  submitIntake(): void {
    if (!this.recordedAudioFile && this.symptomsText.trim().length < 3) {
      this.intakeSuccessMsg.set('Please record a voice note or enter written symptoms first.');
      return;
    }
    this.submittingIntake.set(true);
    const user = this.api.currentUser();
    const fd = new FormData();
    fd.append('patient_id', user?.uid || 'pat-rohan-001');
    fd.append('full_name', user?.full_name || 'Patient');
    fd.append('phone_or_email', user?.email || 'patient@example.com');
    fd.append('preferred_lang', this.selectedLang());
    fd.append('doctor_id', this.selectedDoctorId());
    fd.append('symptoms_text', this.symptomsText);
    fd.append('voice_transcript_hint', this.capturedSpeechHint);
    if (this.portal()?.pending_visit?.episode_id) {
      fd.append('episode_id', this.portal().pending_visit.episode_id);
    }
    if (this.recordedAudioFile) {
      fd.append('voice_audio', this.recordedAudioFile);
    }
    for (const f of this.intakeFiles) {
      fd.append('files', f);
    }

    this.api.submitIntake(fd).subscribe({
      next: (res) => {
        this.submittingIntake.set(false);
        const docName = res.selected_doctor?.full_name || 'Selected Doctor';
        this.latestSubmittedDoctor.set(docName);
        this.latestSubmittedUrgent.set(Boolean(res.episode?.is_urgent));
        this.latestSubmittedSummary.set(res.intake_summary || res.soap_note?.subjective || '');
        this.intakeSuccessMsg.set(
          `Intake sent to ${docName} (Notified ✓ • Urgent: ${res.episode.is_urgent ? 'YES' : 'Routine'}).` +
            (res.last_verified_plan_kept_active ? ' Your previous verified CareLoop plan remains active!' : '')
        );
        this.loadPortal();
      },
      error: (err) => {
        this.submittingIntake.set(false);
        this.intakeSuccessMsg.set(err?.error?.detail || 'Intake submission failed.');
      }
    });
  }

  onPatientRxSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.uploadingPatientRx.set(true);
    this.api.uploadPrescription(this.pendingOrCurrentEpisodeId, 'PATIENT', file).subscribe({
      next: (res) => {
        this.uploadingPatientRx.set(false);
        const count = res.prescription?.digitized_items?.length || 0;
        this.patientRxMsg.set(
          `Handwritten prescription digitized (${count} medicine(s)) and sent to your doctor for review! Your updated CareLoop plan will activate once the doctor approves and signs off.`
        );
        this.loadPortal();
      },
      error: (err) => {
        this.uploadingPatientRx.set(false);
        this.patientRxMsg.set(err?.error?.detail || 'Upload failed.');
      }
    });
  }

  triggerDirectCalendarSync(): void {
    this.syncingCalendar.set(true);
    this.calendarSyncMsg.set('');
    const email = this.portal()?.patient?.phone_or_email || this.api.currentUser()?.email || '';

    if (this.patientCalendarOAuthToken.trim()) {
      this.executeDirectCalendarSync(email);
      return;
    }

    this.api.getGoogleSsoConfig().subscribe({
      next: (cfg) => {
        if (!cfg?.enabled || !cfg?.client_id) {
          this.syncingCalendar.set(false);
          this.calendarSyncMsg.set(
            'Google OAuth Client ID is not configured. Use "Import All (.ics)" or paste an OAuth token.'
          );
          return;
        }
        this.requestGoogleCalendarTokenAndSync(cfg.client_id, email);
      },
      error: () => {
        this.syncingCalendar.set(false);
        this.calendarSyncMsg.set('Unable to load Google OAuth configuration.');
      }
    });
  }

  private requestGoogleCalendarTokenAndSync(clientId: string, email: string): void {
    const win = window as any;
    const launchTokenClient = () => {
      try {
        if (!win.google?.accounts?.oauth2?.initTokenClient) {
          this.syncingCalendar.set(false);
          this.calendarSyncMsg.set('Google OAuth2 library not ready. Please try again.');
          return;
        }
        const tokenClient = win.google.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope: 'https://www.googleapis.com/auth/calendar.events',
          hint: email.includes('@') ? email : undefined,
          callback: (tokenResp: any) => {
            if (tokenResp?.access_token) {
              this.patientCalendarOAuthToken = tokenResp.access_token;
              this.executeDirectCalendarSync(email);
            } else {
              this.syncingCalendar.set(false);
              this.calendarSyncMsg.set(
                tokenResp?.error_description || tokenResp?.error || 'Google Calendar permission was not granted.'
              );
            }
          }
        });
        tokenClient.requestAccessToken({ prompt: 'consent' });
      } catch (e: any) {
        this.syncingCalendar.set(false);
        this.calendarSyncMsg.set(e?.message || 'Could not open Google Calendar authorization popup.');
      }
    };

    if (win.google?.accounts?.oauth2?.initTokenClient) {
      launchTokenClient();
      return;
    }

    const existing = document.getElementById('google-gis-sdk') as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', launchTokenClient, { once: true });
      return;
    }
    const script = document.createElement('script');
    script.id = 'google-gis-sdk';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = launchTokenClient;
    script.onerror = () => {
      this.syncingCalendar.set(false);
      this.calendarSyncMsg.set('Failed to load Google Identity Services script.');
    };
    document.head.appendChild(script);
  }

  private executeDirectCalendarSync(email: string): void {
    this.api
      .autoSyncPatientCalendar(this.activePlanEpisodeId, email, this.patientCalendarOAuthToken || undefined)
      .subscribe({
        next: (res) => {
          this.syncingCalendar.set(false);
          const ws = res.workspace_sync;
          if (ws?.calendar_sync_error) {
            this.calendarSyncMsg.set(`Google Calendar API error: ${ws.calendar_sync_error}`);
            return;
          }
          const liveCount = ws?.live_api_pushed_count ?? 0;
          if (ws?.mode === 'live_patient_google_calendar' && liveCount > 0) {
            this.calendarSyncMsg.set(
              `✓ Pushed ${liveCount} schedule blocks directly to your Google Calendar (${email})!`
            );
          } else {
            this.calendarSyncMsg.set(
              `Prepared ${ws?.live_pushed_events_count || 0} schedule blocks. Grant Calendar permission or use Import All (.ics).`
            );
          }
          this.loadPortal();
        },
        error: (err) => {
          this.syncingCalendar.set(false);
          this.calendarSyncMsg.set(err?.error?.detail || 'Calendar sync failed.');
        }
      });
  }

  downloadAllAsIcs(icsContent: string): void {
    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CareLoop_Patient_Schedule_${this.activePlanEpisodeId}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  }

  isMedChecked(medName: string, slot: string): boolean {
    const checks = this.portal()?.episode?.diet_rules?.medication_checks || {};
    return Boolean(checks[`${medName}|${slot}`]);
  }

  toggleMedCheck(medName: string, slot: 'MORNING' | 'AFTERNOON' | 'NIGHT', event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.api.checkMedicationDose(this.activePlanEpisodeId, medName, slot, checked).subscribe({
      next: () => this.loadPortal()
    });
  }

  logTodayMedEod(): void {
    this.loggingEod.set(true);
    this.eodLogMsg.set('');
    this.api.logMedicationEodSummary(this.activePlanEpisodeId).subscribe({
      next: () => {
        this.loggingEod.set(false);
        this.eodLogMsg.set('✓ End-of-day medication status logged to Longitudinal History & Recovery Logs.');
        this.loadPortal();
      },
      error: (err) => {
        this.loggingEod.set(false);
        this.eodLogMsg.set(err?.error?.detail || 'Could not log EOD summary.');
      }
    });
  }

  onMealPhotoSelected(event: Event): void {
    this.mealPhoto = (event.target as HTMLInputElement).files?.[0] || null;
  }

  runMealCheck(): void {
    this.checkingMeal.set(true);
    this.api.submitRecoveryLog(this.activePlanEpisodeId, 'MEAL_CHECK', this.mealNotes, this.mealPhoto).subscribe({
      next: (res) => {
        this.checkingMeal.set(false);
        this.mealResult.set(res);
        this.loadPortal();
      },
      error: () => this.checkingMeal.set(false)
    });
  }

  onSymptomFileSelected(event: Event): void {
    this.symptomAttachment = (event.target as HTMLInputElement).files?.[0] || null;
  }

  runSymptomCheck(): void {
    this.checkingSymptom.set(true);
    this.api
      .submitRecoveryLog(
        this.activePlanEpisodeId,
        this.symptomLogType,
        this.symptomNotes,
        this.symptomAttachment
      )
      .subscribe({
        next: (res) => {
          this.checkingSymptom.set(false);
          this.symptomResult.set(res);
          this.loadPortal();
        },
        error: () => this.checkingSymptom.set(false)
      });
  }

  saveRuntimeGeminiKey(): void {
    if (!this.runtimeGeminiKey.trim()) return;
    this.api.setGeminiApiKey(this.runtimeGeminiKey.trim()).subscribe({
      next: () => {
        this.geminiKeyMsg.set('✓ Live Gemini 4 Hydrogen Activated!');
        this.runtimeGeminiKey = '';
      },
      error: () => this.geminiKeyMsg.set('Invalid Gemini key.')
    });
  }

  logout(): void {
    this.showProfileMenu.set(false);
    this.api.logout();
    this.router.navigate(['/login']);
  }
}
