import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { CareLoopApiService, EpisodeSummary } from '../services/careloop-api.service';

@Component({
  selector: 'app-doctor-mobile',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="min-h-screen max-w-md mx-auto flex flex-col bg-light-background border-x border-light-outline-variant shadow-sm relative">

      <!-- Dynamic Stitch Mobile Header with Notification Bell & Profile Menu -->
      <header class="sticky top-0 z-30 bg-light-surface-container-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-sm">
        <div *ngIf="activeTab() === 'queue'" class="flex items-center gap-gutter-sm min-w-0">
          <div class="flex items-center justify-center w-8 h-8 rounded bg-brand-teal-tint text-brand-teal border border-light-primary-container shrink-0">
            <span class="material-symbols-outlined text-title-md">all_inclusive</span>
          </div>
          <div class="flex flex-col min-w-0">
            <div class="flex items-center gap-gutter-xs">
              <span class="font-headline text-title-sm text-light-on-surface">CareLoop AI</span>
              <span class="px-gutter-xs py-0.5 rounded bg-brand-teal-tint text-on-brand-teal-tint font-label text-label-sm">OPD</span>
            </div>
            <span class="font-body text-label-sm text-light-on-surface-variant truncate">
              Dr. Sharma • {{ visitRoomEpisodes().length }} in Queue
            </span>
          </div>
        </div>

        <div *ngIf="activeTab() === 'consult'" class="flex items-center gap-gutter-sm min-w-0">
          <button
            type="button"
            (click)="activeTab.set('queue')"
            class="flex items-center justify-center w-8 h-8 rounded bg-brand-teal-tint text-brand-teal border border-light-primary-container shrink-0 cursor-pointer"
          >
            <span class="material-symbols-outlined text-title-md">arrow_back</span>
          </button>
          <div class="flex flex-col min-w-0">
            <span class="font-headline text-title-md text-light-on-surface truncate">
              {{ detail()?.patient?.full_name || 'Select Patient' }}
            </span>
            <span class="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
              UHID {{ detail()?.patient?.chronic_profile?.uhid }} • {{ detail()?.patient?.chronic_profile?.age_sex }}
            </span>
          </div>
        </div>

        <div *ngIf="activeTab() === 'rx'" class="flex items-center gap-gutter-sm min-w-0">
          <div class="flex items-center justify-center w-8 h-8 rounded bg-brand-teal-tint text-brand-teal border border-light-primary-container shrink-0">
            <span class="material-symbols-outlined text-title-md">prescriptions</span>
          </div>
          <div class="flex flex-col min-w-0">
            <span class="font-headline text-title-md text-light-on-surface truncate">Prescription &amp; Sign-Off</span>
            <span class="font-body text-label-sm text-light-on-surface-variant">
              {{ detail()?.patient?.full_name }} • {{ detail()?.patient?.chronic_profile?.age_sex }}
            </span>
          </div>
        </div>

        <div class="flex items-center gap-1.5 shrink-0 relative">
          <!-- Doctor Notifications Bell for Patient-Uploaded Prescriptions -->
          <button
            type="button"
            (click)="showNotifications.set(!showNotifications())"
            class="relative w-8 h-8 rounded-full bg-light-surface-container-low border border-light-outline-variant flex items-center justify-center cursor-pointer"
          >
            <span class="material-symbols-outlined text-title-sm text-brand-teal">notifications</span>
            <span
              *ngIf="doctorNotifications().length"
              class="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-red-flag text-white font-mono text-[10px] flex items-center justify-center"
            >
              {{ doctorNotifications().length }}
            </span>
          </button>

          <div
            *ngIf="showNotifications()"
            class="absolute right-8 top-10 z-50 w-72 rounded-md bg-white border border-light-outline-variant shadow-xl p-3 flex flex-col gap-2"
          >
            <div class="flex items-center justify-between border-b pb-1">
              <span class="font-headline text-xs">Doctor Review Alerts</span>
              <button type="button" (click)="showNotifications.set(false)" class="text-xs cursor-pointer">✕</button>
            </div>
            <p *ngIf="!doctorNotifications().length" class="text-xs text-light-on-surface-variant">
              No pending items awaiting review.
            </p>
            <div
              *ngFor="let n of doctorNotifications()"
              class="w-full rounded border border-follow-up/40 bg-follow-up-container p-2 flex flex-col gap-0.5"
            >
              <span class="font-headline text-xs text-on-follow-up-container">{{ n.patient_name }}</span>
              <span class="font-body text-xs text-on-follow-up-container">
                {{ n.review_item || (n.type === 'INTAKE_SUBMITTED' ? 'Pre-Visit Intake Summary' : 'Uploaded Handwritten Prescription') }}
              </span>
            </div>
          </div>

          <button
            type="button"
            (click)="showProfileMenu.set(!showProfileMenu())"
            class="w-8 h-8 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center font-headline text-label-md cursor-pointer"
          >
            DS
          </button>

          <div
            *ngIf="showProfileMenu()"
            class="absolute right-0 top-10 z-50 w-60 rounded-md bg-white border border-light-outline-variant shadow-lg p-gutter-md flex flex-col gap-gutter-sm"
          >
            <div class="pb-gutter-xs border-b border-light-outline-variant">
              <p class="font-headline text-title-sm text-light-on-surface">
                {{ api.currentUser()?.full_name || 'Dr. Ananya Sharma, MD' }}
              </p>
              <p class="font-mono text-mono-sm text-light-on-surface-variant truncate">
                {{ api.currentUser()?.email || 'dr.sharma@careloop.clinic' }}
              </p>
              <span class="mt-1 inline-block px-2 py-0.5 rounded-full bg-brand-teal-tint text-on-brand-teal-tint font-label text-label-sm">
                DOCTOR PROFILE
              </span>
            </div>
            <button
              type="button"
              (click)="switchToDesktop()"
              class="w-full text-left px-gutter-sm py-gutter-xs rounded hover:bg-light-surface-container-low font-label text-label-md text-light-on-surface flex items-center gap-2 cursor-pointer"
            >
              <span class="material-symbols-outlined text-title-sm">desktop_windows</span>
              <span>Desktop 3-Pane View</span>
            </button>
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
      </header>

      <main class="flex-1 flex flex-col gap-gutter-lg p-gutter-lg pb-section">

        <!-- Patient-Uploaded Prescription Alert Banner (Name + Review Item Only, No Links!) -->
        <div
          *ngIf="detail()?.episode?.diet_rules?.pending_patient_rx_review && activeTab() !== 'queue'"
          class="rounded-md bg-follow-up-container border border-follow-up/50 p-gutter-md flex items-center gap-2"
        >
          <span class="material-symbols-outlined text-on-follow-up-container">notification_important</span>
          <div class="flex flex-col">
            <span class="font-headline text-xs text-on-follow-up-container">{{ detail()?.patient?.full_name }}</span>
            <span class="font-body text-xs text-on-follow-up-container">Uploaded Handwritten Prescription</span>
          </div>
        </div>

        <!-- ==================== TAB 1: VISIT QUEUE WITH CALENDAR TIME RANGE & SORT ==================== -->
        <ng-container *ngIf="activeTab() === 'queue'">
          <div class="relative">
            <span class="material-symbols-outlined text-title-md text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2">search</span>
            <input
              type="search"
              [ngModel]="searchQuery()"
              (ngModelChange)="searchQuery.set($event)"
              placeholder="Search patient name or symptom..."
              class="w-full pl-10 pr-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface focus:border-brand-teal"
            />
          </div>

          <section class="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md shadow-sm flex flex-col gap-gutter-sm">
            <div class="flex items-center justify-between gap-gutter-sm">
              <div class="flex items-center gap-gutter-xs">
                <span class="material-symbols-outlined text-title-sm text-brand-teal">calendar_today</span>
                <span class="font-headline text-title-sm text-light-on-surface">Scheduled</span>
              </div>
              <span class="px-gutter-sm py-gutter-xs rounded-full bg-brand-teal-tint text-on-brand-teal-tint font-mono text-mono-sm tabular-nums">
                {{ filteredEpisodes().length }} scheduled
              </span>
            </div>
            <div class="grid grid-cols-2 gap-gutter-xs p-gutter-xs rounded bg-light-surface-container-low">
              <button
                *ngFor="let t of rangeTabs"
                type="button"
                (click)="setRangeTab(t.key)"
                [class]="rangeTab() === t.key
                  ? 'py-gutter-xs px-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer'
                  : 'py-gutter-xs px-gutter-sm rounded text-light-on-surface-variant font-label text-label-sm cursor-pointer'"
              >
                {{ t.label }}
              </button>
            </div>

            <div *ngIf="rangeTab() === 'range'" class="grid grid-cols-2 gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant">
              <label class="flex flex-col gap-0.5">
                <span class="font-label text-label-sm text-light-outline">From Date</span>
                <input
                  type="date"
                  [ngModel]="mobileDateFrom()"
                  (ngModelChange)="mobileDateFrom.set($event)"
                  class="w-full px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-sm"
                />
              </label>
              <label class="flex flex-col gap-0.5">
                <span class="font-label text-label-sm text-light-outline">To Date</span>
                <input
                  type="date"
                  [ngModel]="mobileDateTo()"
                  (ngModelChange)="mobileDateTo.set($event)"
                  class="w-full px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-sm"
                />
              </label>
            </div>
          </section>

          <!-- Unified Roster Mode ('All Patients') -->
          <section
            *ngIf="rangeTab() === 'all'"
            class="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
          >
            <header class="flex items-center justify-between gap-gutter-sm">
              <div>
                <h1 class="font-headline text-title-md text-light-on-surface">All Patients</h1>
                <p class="font-body text-body-sm text-light-on-surface-variant">Unified roster • No bifurcation</p>
              </div>
              <span class="px-gutter-sm py-gutter-xs rounded-full bg-brand-teal-tint text-on-brand-teal-tint font-mono text-mono-sm tabular-nums">
                {{ filteredEpisodes().length }}
              </span>
            </header>

            <div class="flex items-center justify-between gap-gutter-sm">
              <span class="font-label text-label-sm text-light-on-surface-variant shrink-0">Sort by</span>
              <select
                [ngModel]="sortBy()"
                (ngModelChange)="onSortChange($event)"
                class="flex-1 rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-label text-label-sm"
              >
                <option *ngFor="let s of sortOptions" [value]="s.key">{{ s.label }}</option>
              </select>
            </div>

            <div class="flex flex-col gap-gutter-sm">
              <!-- NO UHID shown — ONLY Reason of Visit -->
              <article
                *ngFor="let ep of filteredEpisodes()"
                (click)="openPatient(ep.id)"
                [class]="selectedEpisodeId() === ep.id
                  ? 'rounded border-2 border-brand-teal bg-brand-teal-tint/40 p-gutter-md flex flex-col gap-gutter-xs cursor-pointer'
                  : 'rounded border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md flex flex-col gap-gutter-xs cursor-pointer'"
              >
                <div class="flex items-center justify-between gap-gutter-sm">
                  <span class="font-headline text-title-sm text-light-on-surface">{{ ep.patient_name }}</span>
                  <span class="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{{ ep.visit_slot }}</span>
                </div>
                <p class="font-body text-body-sm text-light-on-surface-variant">{{ ep.visit_reason }}</p>
                <div class="flex flex-wrap items-center gap-gutter-xs pt-gutter-xs">
                  <span *ngIf="ep.is_urgent" class="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-red-flag-container text-on-red-flag-container font-label text-label-sm">
                    <span class="material-symbols-outlined text-label-md">warning</span> Urgent
                  </span>
                  <span *ngIf="ep.pending_patient_rx_review" class="inline-flex items-center gap-1 px-gutter-sm py-0.5 rounded-full bg-follow-up-container text-on-follow-up-container border border-follow-up/40 font-label text-label-sm">
                    <span class="material-symbols-outlined text-label-md">notification_important</span> Patient Rx • Review
                  </span>
                  <span *ngIf="ep.status === 'ACTIVE_RECOVERY'" class="px-gutter-sm py-0.5 rounded-full bg-verified-container text-on-verified-container font-label text-label-sm">
                    Verified
                  </span>
                  <span [class]="ep.intake_complete ? 'px-gutter-sm py-0.5 rounded-full bg-verified-container text-on-verified-container font-label text-label-sm' : 'px-gutter-sm py-0.5 rounded-full bg-follow-up-container text-on-follow-up-container font-label text-label-sm'">
                    {{ ep.intake_complete ? 'Intake Complete' : 'Intake Pending' }}
                  </span>
                </div>
              </article>
            </div>
          </section>

          <!-- Visit Room + Verified Sections -->
          <ng-container *ngIf="rangeTab() !== 'all'">
            <section class="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <header class="flex items-center justify-between gap-gutter-sm">
                <div>
                  <h1 class="font-headline text-title-md text-light-on-surface">Visit Room</h1>
                  <p class="font-body text-body-sm text-light-on-surface-variant">Arrived • Triage &amp; intake status</p>
                </div>
                <span class="px-gutter-sm py-gutter-xs rounded-full bg-brand-teal-tint text-on-brand-teal-tint font-mono text-mono-sm tabular-nums">
                  {{ visitRoomEpisodes().length }}
                </span>
              </header>

              <div class="flex items-center justify-between gap-gutter-sm">
                <span class="font-label text-label-sm text-light-on-surface-variant shrink-0">Sort by</span>
                <select
                  [ngModel]="sortBy()"
                  (ngModelChange)="onSortChange($event)"
                  class="flex-1 rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-label text-label-sm"
                >
                  <option *ngFor="let s of sortOptions" [value]="s.key">{{ s.label }}</option>
                </select>
              </div>

              <div class="flex flex-col gap-gutter-sm">
                <!-- NO UHID shown — ONLY Reason of Visit -->
                <article
                  *ngFor="let ep of visitRoomEpisodes()"
                  (click)="openPatient(ep.id)"
                  [class]="selectedEpisodeId() === ep.id
                    ? 'rounded border-2 border-brand-teal bg-brand-teal-tint/40 p-gutter-md flex flex-col gap-gutter-xs cursor-pointer'
                    : 'rounded border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md flex flex-col gap-gutter-xs cursor-pointer'"
                >
                  <div class="flex items-center justify-between gap-gutter-sm">
                    <span class="font-headline text-title-sm text-light-on-surface">{{ ep.patient_name }}</span>
                    <span class="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{{ ep.visit_slot }}</span>
                  </div>
                  <p class="font-body text-body-sm text-light-on-surface-variant">{{ ep.visit_reason }}</p>
                  <div class="flex flex-wrap items-center gap-gutter-xs pt-gutter-xs">
                    <span *ngIf="ep.is_urgent" class="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-red-flag-container text-on-red-flag-container font-label text-label-sm">
                      <span class="material-symbols-outlined text-label-md">warning</span> Urgent
                    </span>
                    <span *ngIf="ep.pending_patient_rx_review" class="inline-flex items-center gap-1 px-gutter-sm py-0.5 rounded-full bg-follow-up-container text-on-follow-up-container border border-follow-up/40 font-label text-label-sm">
                      <span class="material-symbols-outlined text-label-md">notification_important</span> Patient Rx • Review
                    </span>
                    <span [class]="ep.intake_complete ? 'px-gutter-sm py-0.5 rounded-full bg-verified-container text-on-verified-container font-label text-label-sm' : 'px-gutter-sm py-0.5 rounded-full bg-follow-up-container text-on-follow-up-container font-label text-label-sm'">
                      {{ ep.intake_complete ? 'Intake Complete' : 'Intake Pending' }}
                    </span>
                  </div>
                </article>
              </div>
            </section>

            <section class="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
              <header class="flex items-center justify-between gap-gutter-sm">
                <div>
                  <h2 class="font-headline text-title-sm text-light-on-surface">Doctor-Verified Visits</h2>
                  <p class="font-body text-body-sm text-light-on-surface-variant">CareLoop active • Signed off</p>
                </div>
                <span class="px-gutter-sm py-gutter-xs rounded-full bg-verified-container text-on-verified-container font-mono text-mono-sm tabular-nums">
                  {{ verifiedEpisodes().length }}
                </span>
              </header>
              <div
                *ngFor="let ep of verifiedEpisodes()"
                (click)="openPatient(ep.id)"
                class="rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-md flex items-center justify-between gap-gutter-sm cursor-pointer"
              >
                <div class="flex flex-col">
                  <span class="font-headline text-title-sm text-light-on-surface">{{ ep.patient_name }}</span>
                  <span class="font-body text-body-sm text-light-on-surface-variant">{{ ep.visit_reason }}</span>
                </div>
                <span class="px-gutter-sm py-0.5 rounded-full bg-verified-container text-on-verified-container font-label text-label-sm shrink-0">
                  Verified
                </span>
              </div>
            </section>
          </ng-container>
        </ng-container>

        <!-- ==================== TAB 2: CONSULTATION & ASSESSMENT ==================== -->
        <ng-container *ngIf="activeTab() === 'consult' && detail() as d">
          <section class="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md shadow-sm grid grid-cols-2 gap-gutter-sm">
            <div class="flex flex-col">
              <span class="font-label text-label-sm text-light-on-surface-variant">Scheduled</span>
              <span class="font-mono text-mono-sm text-light-on-surface">{{ d.patient?.chronic_profile?.visit_slot || 'Today' }}</span>
            </div>
            <div class="flex flex-col">
              <span class="font-label text-label-sm text-light-on-surface-variant">Status</span>
              <span class="font-mono text-mono-sm text-light-on-surface">{{ d.episode?.status }}</span>
            </div>
          </section>

          <!-- S: Intake Summary -->
          <article class="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
            <header class="flex items-center justify-between">
              <div class="flex items-center gap-gutter-sm">
                <span class="inline-flex items-center justify-center w-6 h-6 rounded bg-brand-teal-tint text-on-brand-teal-tint font-headline text-label-md">S</span>
                <h1 class="font-headline text-title-md text-light-on-surface">Intake Summary</h1>
              </div>
              <button *ngIf="!isVerified()" type="button" (click)="saveDraftEdits()" class="px-2.5 py-1 rounded bg-light-primary text-white font-label text-label-sm cursor-pointer">Save</button>
            </header>
            <textarea rows="3" [(ngModel)]="editableSubjective" [disabled]="isVerified()" class="w-full rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-sm font-body text-body-sm"></textarea>
            <div *ngIf="(d.latest_documents || []).length" class="flex flex-col gap-1 pt-2 border-t border-light-outline-variant">
              <span class="font-label text-xs text-light-on-surface">Uploaded Audio, Images &amp; Documents (Latest)</span>
              <div *ngFor="let doc of d.latest_documents" class="p-2 rounded bg-light-surface-container-low border border-light-outline-variant flex items-center gap-2 text-xs">
                <span class="material-symbols-outlined text-sm text-brand-teal">{{ doc.doc_type === 'VOICE_INTAKE_AUDIO' ? 'mic' : 'description' }}</span>
                <span class="truncate font-mono">{{ doc.extracted_metadata?.filename || doc.doc_type }}</span>
              </div>
            </div>
          </article>

          <!-- A: Assessment — Red Flags & What's Good -->
          <article class="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
            <header class="flex items-center gap-gutter-sm">
              <span class="inline-flex items-center justify-center w-6 h-6 rounded bg-brand-teal-tint text-on-brand-teal-tint font-headline text-label-md">A</span>
              <h2 class="font-headline text-title-md text-light-on-surface">Assessment — Red Flags &amp; What's Good</h2>
            </header>
            <div
              *ngFor="let rf of d.soap_note?.red_flags || []"
              [class]="rf.severity === 'CRITICAL'
                ? 'rounded bg-red-flag-container border border-red-flag/20 p-gutter-md flex flex-col gap-gutter-xs'
                : rf.severity === 'GOOD'
                  ? 'rounded bg-verified-container border border-verified/20 p-gutter-md flex flex-col gap-gutter-xs'
                  : 'rounded bg-follow-up-container border border-follow-up/20 p-gutter-md flex flex-col gap-gutter-xs'"
            >
              <span class="font-label text-label-md">{{ rf.severity === 'GOOD' ? "What's Good — " + rf.title : rf.title }}</span>
              <p class="font-body text-body-sm">{{ rf.detail }}</p>
            </div>
          </article>

          <!-- Structured Longitudinal Medical Context Card (White Card Surface — Below Assessment, Above Objective!) -->
          <article class="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
            <header class="flex items-center justify-between gap-2 pb-1.5 border-b border-light-outline-variant">
              <div class="flex items-center gap-1.5">
                <span class="material-symbols-outlined text-title-sm text-brand-teal">clinical_notes</span>
                <h2 class="font-headline text-title-sm text-light-on-surface">Longitudinal Medical Context</h2>
              </div>
              <span class="px-2 py-0.5 rounded-full bg-brand-teal-tint text-on-brand-teal-tint font-mono text-[11px]">{{ d.medical_documents?.length || 0 }} docs</span>
            </header>

            <div class="rounded bg-light-surface-container-low border border-light-outline-variant p-2.5 flex flex-col gap-1">
              <span class="font-label text-[10px] uppercase tracking-wider text-light-outline">Past Conditions &amp; Allergies</span>
              <div class="flex flex-wrap gap-1">
                <span
                  *ngFor="let cond of pastConditionsList()"
                  class="px-2 py-0.5 rounded-full bg-white border border-light-outline-variant font-label text-[11px] text-light-on-surface"
                >
                  {{ cond }}
                </span>
                <span *ngIf="!pastConditionsList().length" class="font-body text-xs text-light-on-surface-variant">
                  No prior chronic conditions documented
                </span>
                <span
                  *ngFor="let al of d.patient?.chronic_profile?.allergies || []"
                  class="px-2 py-0.5 rounded-full bg-red-flag-container text-on-red-flag-container font-label text-[11px]"
                >
                  Allergy: {{ al }}
                </span>
              </div>
            </div>

            <div class="rounded bg-light-surface-container-low border border-light-outline-variant p-2.5 flex flex-col gap-1">
              <span class="font-label text-[10px] uppercase tracking-wider text-light-outline">Prior Medications</span>
              <div class="flex flex-wrap gap-1">
                <span
                  *ngFor="let pm of priorMedicationsList()"
                  class="px-2 py-0.5 rounded-full bg-brand-teal-tint border border-light-primary-container font-mono text-[11px] text-on-brand-teal-tint"
                >
                  {{ pm }}
                </span>
                <span *ngIf="!priorMedicationsList().length" class="font-body text-xs text-light-on-surface-variant">
                  None documented
                </span>
              </div>
            </div>

            <div class="rounded bg-light-surface-container-low border border-light-outline-variant p-2.5 flex flex-col gap-1">
              <span class="font-label text-[10px] uppercase tracking-wider text-light-outline">Current Intake &amp; Trend</span>
              <p class="font-body text-xs text-light-on-surface leading-relaxed">{{ currentIntakeClean() }}</p>
              <p class="font-body text-[11px] text-light-on-surface-variant">{{ longitudinalTrendClean() }}</p>
            </div>
          </article>

          <!-- O: Objective — Extracted Lab Biomarkers & Vitals -->
          <article class="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
            <header class="flex items-center justify-between">
              <div class="flex items-center gap-gutter-sm">
                <span class="inline-flex items-center justify-center w-6 h-6 rounded bg-brand-teal-tint text-on-brand-teal-tint font-headline text-label-md">O</span>
                <h2 class="font-headline text-title-md text-light-on-surface">Lab Biomarkers &amp; Vitals</h2>
              </div>
              <span class="font-label text-label-sm text-light-on-surface-variant">OCR + Triage</span>
            </header>
            <div *ngFor="let bm of d.soap_note?.objective_biomarkers || []" class="rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-md flex items-center justify-between">
              <div class="flex flex-col">
                <span class="font-headline text-title-sm">{{ bm.name }}</span>
                <span class="font-mono text-mono-sm text-light-on-surface-variant">{{ bm.date }} • {{ bm.source }} • Ref {{ bm.reference }}</span>
              </div>
              <div class="flex flex-col items-end gap-0.5">
                <span class="font-mono text-mono-md">{{ bm.observed }}</span>
                <span class="px-2 py-0.5 rounded-full bg-red-flag-container text-on-red-flag-container font-label text-label-sm">{{ bm.flag }}</span>
              </div>
            </div>
          </article>

          <!-- Full Cross-Doctor Longitudinal History & Timeline Button on Mobile OPD -->
          <button
            type="button"
            (click)="showMobileTimeline.set(true)"
            class="w-full py-2.5 px-4 rounded-md bg-light-primary text-white font-label text-label-md flex items-center justify-center gap-2 cursor-pointer"
          >
            <span class="material-symbols-outlined text-title-sm">timeline</span>
            <span>Show Longitudinal History &amp; Logs ({{ d.longitudinal_timeline?.length || 0 }})</span>
          </button>
        </ng-container>

        <!-- ==================== TAB 3: FULLY EDITABLE RX, DIET, SCHEDULES & SIGN-OFF ==================== -->
        <ng-container *ngIf="activeTab() === 'rx' && detail() as d">

          <!-- Unlock Banner if Doctor Opened an Already-Verified Visit (e.g. Suresh Patel) -->
          <div
            *ngIf="isVerified()"
            class="rounded-md bg-verified-container border border-verified/30 p-gutter-md flex items-center justify-between gap-2"
          >
            <span class="font-body text-xs text-on-verified-container">
              Plan is currently verified &amp; locked. Tap Unlock to edit prescriptions or schedules.
            </span>
            <button
              type="button"
              (click)="unlockForEditing()"
              class="px-3 py-1.5 rounded bg-light-primary text-white font-label text-xs shrink-0 cursor-pointer"
            >
              Unlock to Edit
            </button>
          </div>

          <article class="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
            <header class="flex items-center justify-between gap-gutter-sm">
              <h1 class="font-headline text-title-md text-light-on-surface">Prescription &amp; Schedules</h1>
              <button
                *ngIf="!isVerified()"
                type="button"
                (click)="saveDraftEdits()"
                class="px-3 py-1 rounded bg-brand-teal-tint text-on-brand-teal-tint border border-brand-teal font-label text-xs cursor-pointer"
              >
                Save Edits
              </button>
            </header>

            <p *ngIf="saveFeedback()" class="rounded bg-verified-container text-on-verified-container px-3 py-1.5 text-xs font-label">
              {{ saveFeedback() }}
            </p>

            <label *ngIf="!isVerified()" class="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer">
              <span class="material-symbols-outlined text-title-sm">upload_file</span>
              <span>{{ uploadingRx() ? 'Digitizing...' : 'Add Prescription Document' }}</span>
              <input type="file" accept=".pdf,image/*" (change)="onRxUpload($event)" class="sr-only" />
            </label>

            <!-- 1. Editable Medications + Mark Medications Reviewed Button -->
            <div class="pt-gutter-sm border-t border-light-outline-variant flex flex-col gap-gutter-sm">
              <div class="flex items-center justify-between">
                <span class="font-headline text-title-sm text-light-on-surface">1. Medications ({{ editableMedications.length }})</span>
                <button *ngIf="!isVerified()" type="button" (click)="addMedRow()" class="px-2.5 py-1 rounded bg-brand-teal-tint text-on-brand-teal-tint font-label text-xs cursor-pointer">+ Add Medication</button>
              </div>

              <div *ngFor="let m of editableMedications; let mi = index; trackBy: trackIdx" class="rounded border border-light-outline-variant bg-light-surface-container-low p-2.5 flex flex-col gap-1.5">
                <div class="grid grid-cols-[1fr_90px_auto] gap-1.5 items-center">
                  <input type="text" [ngModel]="m.medicine_name" (ngModelChange)="m.medicine_name = $event; cMeds.set(false)" [disabled]="isVerified()" placeholder="Medicine name" class="w-full px-2 py-1.5 rounded border border-light-outline-variant bg-white font-headline text-title-sm" />
                  <input type="text" [ngModel]="m.dose" (ngModelChange)="m.dose = $event; cMeds.set(false)" [disabled]="isVerified()" placeholder="Dose" class="w-full px-2 py-1.5 rounded border border-light-outline-variant bg-white font-mono text-mono-sm" />
                  <button *ngIf="!isVerified()" type="button" (click)="removeMedRow(mi)" class="w-7 h-7 rounded bg-red-flag-container text-red-flag font-label cursor-pointer">✕</button>
                </div>
                <div class="grid grid-cols-2 gap-1.5">
                  <input type="text" [ngModel]="m.frequency" (ngModelChange)="m.frequency = $event; cMeds.set(false)" [disabled]="isVerified()" placeholder="Frequency (OD/BD/HS)" class="w-full px-2 py-1.5 rounded border border-light-outline-variant bg-white font-body text-body-sm" />
                  <input type="text" [ngModel]="m.timing" (ngModelChange)="m.timing = $event; cMeds.set(false)" [disabled]="isVerified()" placeholder="Duration (e.g. 30 days)" class="w-full px-2 py-1.5 rounded border border-light-outline-variant bg-white font-mono text-mono-sm" />
                </div>
                <input type="text" [ngModel]="m.context_note" (ngModelChange)="m.context_note = $event; cMeds.set(false)" [disabled]="isVerified()" placeholder="Patient instruction (vernacular / English)" class="w-full px-2 py-1.5 rounded border border-light-outline-variant bg-white font-body text-xs" />
              </div>

              <button
                *ngIf="!isVerified()"
                type="button"
                (click)="cMeds.set(!cMeds())"
                [class]="cMeds() ? 'w-full py-2 rounded bg-verified text-white font-label text-label-sm cursor-pointer' : 'w-full py-2 rounded bg-brand-teal-tint text-on-brand-teal-tint border border-brand-teal font-label text-label-sm cursor-pointer'"
              >
                {{ cMeds() ? '✓ Medications Reviewed' : 'Mark Medications as Reviewed' }}
              </button>
            </div>

            <!-- 2. Editable Dietary Guidelines + Mark Diet Reviewed Button -->
            <div class="pt-gutter-sm border-t border-light-outline-variant flex flex-col gap-gutter-sm">
              <div class="flex items-center justify-between">
                <span class="font-headline text-title-sm text-light-on-surface">2. Dietary Guidelines ({{ editableGuidelines.length }})</span>
                <button *ngIf="!isVerified()" type="button" (click)="addDietRow()" class="px-2.5 py-1 rounded bg-brand-teal-tint text-on-brand-teal-tint font-label text-xs cursor-pointer">+ Add Diet</button>
              </div>
              <div *ngFor="let g of editableGuidelines; let gi = index; trackBy: trackIdx" class="flex items-center gap-1.5">
                <input type="text" [ngModel]="editableGuidelines[gi]" (ngModelChange)="editableGuidelines[gi] = $event; cDiet.set(false)" [disabled]="isVerified()" placeholder="Enter dietary rule..." class="w-full px-2.5 py-1.5 rounded border border-light-outline-variant bg-white font-body text-body-sm" />
                <button *ngIf="!isVerified()" type="button" (click)="removeDietRow(gi)" class="w-7 h-7 rounded bg-red-flag-container text-red-flag shrink-0 cursor-pointer">✕</button>
              </div>
              <button
                *ngIf="!isVerified()"
                type="button"
                (click)="cDiet.set(!cDiet())"
                [class]="cDiet() ? 'w-full py-2 rounded bg-verified text-white font-label text-label-sm cursor-pointer' : 'w-full py-2 rounded bg-brand-teal-tint text-on-brand-teal-tint border border-brand-teal font-label text-label-sm cursor-pointer'"
              >
                {{ cDiet() ? '✓ Diet Reviewed' : 'Mark Diet as Reviewed' }}
              </button>
            </div>

            <!-- 3. Fully Editable Calendar Schedules (Medication + Dietary + Guideline Schedules!) -->
            <div class="pt-gutter-sm border-t border-light-outline-variant flex flex-col gap-gutter-sm">
              <span class="font-headline text-title-sm text-light-on-surface">3. Calendar Schedules &amp; Follow-Up</span>

              <!-- Medication Schedules -->
              <div class="rounded border border-light-outline-variant p-2.5 flex flex-col gap-2">
                <div class="flex items-center justify-between">
                  <span class="font-label text-label-sm text-light-on-surface">Medication Schedules ({{ medSchedules.length }})</span>
                  <button *ngIf="!isVerified()" type="button" (click)="addSchedule('MED')" class="px-2 py-0.5 rounded bg-brand-teal-tint text-on-brand-teal-tint text-xs font-label cursor-pointer">+ Add</button>
                </div>
                <div *ngFor="let s of medSchedules; let si = index; trackBy: trackIdx" class="p-2.5 rounded bg-light-surface-container-low border border-light-outline-variant text-xs flex flex-col gap-1.5">
                  <div class="flex items-center justify-between gap-1">
                    <span class="font-label text-brand-teal">Attached Medication (Select or Edit):</span>
                    <button *ngIf="!isVerified()" type="button" (click)="removeSchedule('MED', si)" class="w-6 h-6 rounded bg-red-flag-container text-red-flag cursor-pointer">✕</button>
                  </div>
                  <select *ngIf="editableMedications.length && !isVerified()" [ngModel]="s.linked_item" (ngModelChange)="s.linked_item = $event; syncSched(s); cGuide.set(false)" class="w-full px-2 py-1 rounded border border-light-outline-variant bg-white">
                    <option [value]="s.linked_item">{{ s.linked_item || 'Choose from prescription...' }}</option>
                    <option *ngFor="let m of editableMedications" [value]="(m.medicine_name + ' ' + m.dose).trim()">{{ m.medicine_name }} {{ m.dose }} ({{ m.frequency }})</option>
                  </select>
                  <input type="text" [ngModel]="s.linked_item" (ngModelChange)="s.linked_item = $event; syncSched(s); cGuide.set(false)" [disabled]="isVerified()" placeholder="Medication schedule title..." class="w-full px-2 py-1.5 rounded border border-light-outline-variant bg-white font-body" />
                  <div class="grid grid-cols-2 gap-1.5">
                    <label class="flex flex-col gap-0.5"><span class="text-[10px] text-light-outline">Start Date</span><input type="date" [ngModel]="s.start_date" (ngModelChange)="s.start_date = $event; syncSched(s); cGuide.set(false)" [disabled]="isVerified()" class="px-1.5 py-1 rounded border bg-white font-mono" /></label>
                    <label class="flex flex-col gap-0.5"><span class="text-[10px] text-light-outline">End Date</span><input type="date" [ngModel]="s.end_date" (ngModelChange)="s.end_date = $event; syncSched(s); cGuide.set(false)" [disabled]="isVerified()" class="px-1.5 py-1 rounded border bg-white font-mono" /></label>
                  </div>
                  <div class="grid grid-cols-2 gap-1.5">
                    <label class="flex flex-col gap-0.5"><span class="text-[10px] text-light-outline">Time</span><input type="time" [ngModel]="s.time_24h" (ngModelChange)="s.time_24h = $event; syncSched(s); cGuide.set(false)" [disabled]="isVerified()" class="px-1.5 py-1 rounded border bg-white font-mono" /></label>
                    <label class="flex flex-col gap-0.5"><span class="text-[10px] text-light-outline">Recurrence</span>
                      <select [ngModel]="s.recurrence_rule" (ngModelChange)="s.recurrence_rule = $event; syncSched(s); cGuide.set(false)" [disabled]="isVerified()" class="px-1.5 py-1 rounded border bg-white">
                        <option value="DAILY">Daily</option>
                        <option value="TWICE_DAILY">Twice Daily</option>
                        <option value="WEEKLY">Weekly</option>
                        <option value="ONCE">One-Time</option>
                      </select>
                    </label>
                  </div>
                </div>
              </div>

              <!-- Dietary Schedules -->
              <div class="rounded border border-light-outline-variant p-2.5 flex flex-col gap-2">
                <div class="flex items-center justify-between">
                  <span class="font-label text-label-sm text-light-on-surface">Dietary Schedules ({{ dietSchedules.length }})</span>
                  <button *ngIf="!isVerified()" type="button" (click)="addSchedule('DIET')" class="px-2 py-0.5 rounded bg-brand-teal-tint text-on-brand-teal-tint text-xs font-label cursor-pointer">+ Add</button>
                </div>
                <div *ngFor="let s of dietSchedules; let di = index; trackBy: trackIdx" class="p-2.5 rounded bg-light-surface-container-low border border-light-outline-variant text-xs flex flex-col gap-1.5">
                  <div class="flex items-center justify-between gap-1">
                    <span class="font-label text-brand-teal">Attached Diet Rule (Select or Edit):</span>
                    <button *ngIf="!isVerified()" type="button" (click)="removeSchedule('DIET', di)" class="w-6 h-6 rounded bg-red-flag-container text-red-flag cursor-pointer">✕</button>
                  </div>
                  <select *ngIf="editableGuidelines.length && !isVerified()" [ngModel]="s.linked_item" (ngModelChange)="s.linked_item = $event; syncSched(s); cGuide.set(false)" class="w-full px-2 py-1 rounded border border-light-outline-variant bg-white">
                    <option [value]="s.linked_item">{{ s.linked_item || 'Choose dietary guideline...' }}</option>
                    <option *ngFor="let g of editableGuidelines" [value]="g">{{ g }}</option>
                  </select>
                  <input type="text" [ngModel]="s.linked_item" (ngModelChange)="s.linked_item = $event; syncSched(s); cGuide.set(false)" [disabled]="isVerified()" placeholder="Dietary schedule instruction..." class="w-full px-2 py-1.5 rounded border border-light-outline-variant bg-white font-body" />
                  <div class="grid grid-cols-2 gap-1.5">
                    <label class="flex flex-col gap-0.5"><span class="text-[10px] text-light-outline">Start Date</span><input type="date" [ngModel]="s.start_date" (ngModelChange)="s.start_date = $event; syncSched(s); cGuide.set(false)" [disabled]="isVerified()" class="px-1.5 py-1 rounded border bg-white font-mono" /></label>
                    <label class="flex flex-col gap-0.5"><span class="text-[10px] text-light-outline">End Date</span><input type="date" [ngModel]="s.end_date" (ngModelChange)="s.end_date = $event; syncSched(s); cGuide.set(false)" [disabled]="isVerified()" class="px-1.5 py-1 rounded border bg-white font-mono" /></label>
                  </div>
                  <div class="grid grid-cols-2 gap-1.5">
                    <label class="flex flex-col gap-0.5"><span class="text-[10px] text-light-outline">Time</span><input type="time" [ngModel]="s.time_24h" (ngModelChange)="s.time_24h = $event; syncSched(s); cGuide.set(false)" [disabled]="isVerified()" class="px-1.5 py-1 rounded border bg-white font-mono" /></label>
                    <label class="flex flex-col gap-0.5"><span class="text-[10px] text-light-outline">Recurrence</span>
                      <select [ngModel]="s.recurrence_rule" (ngModelChange)="s.recurrence_rule = $event; syncSched(s); cGuide.set(false)" [disabled]="isVerified()" class="px-1.5 py-1 rounded border bg-white">
                        <option value="DAILY">Daily</option>
                        <option value="TWICE_DAILY">Twice Daily</option>
                        <option value="WEEKLY">Weekly</option>
                        <option value="ONCE">One-Time</option>
                      </select>
                    </label>
                  </div>
                </div>
              </div>

              <!-- Guidelines Schedules -->
              <div class="rounded border border-light-outline-variant p-2.5 flex flex-col gap-2">
                <div class="flex items-center justify-between">
                  <span class="font-label text-label-sm text-light-on-surface">Guidelines Schedules ({{ guideSchedules.length }})</span>
                  <button *ngIf="!isVerified()" type="button" (click)="addSchedule('GUIDE')" class="px-2 py-0.5 rounded bg-brand-teal-tint text-on-brand-teal-tint text-xs font-label cursor-pointer">+ Add</button>
                </div>
                <div *ngFor="let s of guideSchedules; let gi = index; trackBy: trackIdx" class="p-2.5 rounded bg-light-surface-container-low border border-light-outline-variant text-xs flex flex-col gap-1.5">
                  <div class="flex items-center justify-between gap-1">
                    <span class="font-label text-brand-teal">Care Guideline Instruction:</span>
                    <button *ngIf="!isVerified()" type="button" (click)="removeSchedule('GUIDE', gi)" class="w-6 h-6 rounded bg-red-flag-container text-red-flag cursor-pointer">✕</button>
                  </div>
                  <input type="text" [ngModel]="s.linked_item" (ngModelChange)="s.linked_item = $event; syncSched(s); cGuide.set(false)" [disabled]="isVerified()" placeholder="Care guideline..." class="w-full px-2 py-1.5 rounded border border-light-outline-variant bg-white font-body" />
                  <div class="grid grid-cols-2 gap-1.5">
                    <label class="flex flex-col gap-0.5"><span class="text-[10px] text-light-outline">Start Date</span><input type="date" [ngModel]="s.start_date" (ngModelChange)="s.start_date = $event; syncSched(s); cGuide.set(false)" [disabled]="isVerified()" class="px-1.5 py-1 rounded border bg-white font-mono" /></label>
                    <label class="flex flex-col gap-0.5"><span class="text-[10px] text-light-outline">End Date</span><input type="date" [ngModel]="s.end_date" (ngModelChange)="s.end_date = $event; syncSched(s); cGuide.set(false)" [disabled]="isVerified()" class="px-1.5 py-1 rounded border bg-white font-mono" /></label>
                  </div>
                  <div class="grid grid-cols-2 gap-1.5">
                    <label class="flex flex-col gap-0.5"><span class="text-[10px] text-light-outline">Time</span><input type="time" [ngModel]="s.time_24h" (ngModelChange)="s.time_24h = $event; syncSched(s); cGuide.set(false)" [disabled]="isVerified()" class="px-1.5 py-1 rounded border bg-white font-mono" /></label>
                    <label class="flex flex-col gap-0.5"><span class="text-[10px] text-light-outline">Recurrence</span>
                      <select [ngModel]="s.recurrence_rule" (ngModelChange)="s.recurrence_rule = $event; syncSched(s); cGuide.set(false)" [disabled]="isVerified()" class="px-1.5 py-1 rounded border bg-white">
                        <option value="DAILY">Daily</option>
                        <option value="WEEKLY">Weekly</option>
                        <option value="ONCE">One-Time</option>
                      </select>
                    </label>
                  </div>
                </div>
              </div>

              <!-- Editable Follow-Up Appointment -->
              <div class="rounded border border-light-outline-variant bg-light-surface-container-low p-2.5 flex flex-col gap-1.5">
                <span class="font-label text-label-sm text-brand-teal">Follow-Up Appointment (Patient Calendar Only)</span>
                <div class="grid grid-cols-2 gap-1.5">
                  <input type="date" [(ngModel)]="appointmentDate" [disabled]="isVerified()" class="px-2 py-1 rounded border bg-white font-mono text-xs" />
                  <input type="time" [(ngModel)]="appointmentTime" [disabled]="isVerified()" class="px-2 py-1 rounded border bg-white font-mono text-xs" />
                </div>
                <select [(ngModel)]="appointmentMode" [disabled]="isVerified()" class="px-2 py-1 rounded border bg-white text-xs">
                  <option value="In-Clinic OPD">In-Clinic OPD</option>
                  <option value="Tele-Consult">Tele-Consult</option>
                </select>
                <input type="text" [(ngModel)]="appointmentNotes" [disabled]="isVerified()" placeholder="Follow-up notes..." class="px-2 py-1 rounded border bg-white text-xs" />
              </div>

              <button
                *ngIf="!isVerified()"
                type="button"
                (click)="cGuide.set(!cGuide())"
                [class]="cGuide() ? 'w-full py-2 rounded bg-verified text-white font-label text-label-sm cursor-pointer' : 'w-full py-2 rounded bg-brand-teal-tint text-on-brand-teal-tint border border-brand-teal font-label text-label-sm cursor-pointer'"
              >
                {{ cGuide() ? '✓ Guidelines & Schedules Reviewed' : 'Mark Guidelines as Reviewed' }}
              </button>
            </div>
          </article>

          <!-- Doctor Verification & Sign-Off Card -->
          <article class="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
            <header class="pb-gutter-sm border-b border-light-outline-variant">
              <h2 class="font-headline text-title-md text-light-on-surface">Doctor Verification &amp; Sign-Off</h2>
            </header>

            <div class="flex flex-col gap-gutter-sm">
              <span class="font-headline text-title-sm text-light-on-surface">Sign-Off Checklist (Driven by section review buttons)</span>
              <div class="flex items-center justify-between p-gutter-md rounded border border-light-outline-variant">
                <div class="flex items-center gap-2"><input type="checkbox" [checked]="cDiet()" disabled class="w-4 h-4 text-verified" /><span>Diet reviewed</span></div>
                <span class="text-xs font-mono">{{ cDiet() ? '✓' : 'Pending' }}</span>
              </div>
              <div class="flex items-center justify-between p-gutter-md rounded border border-light-outline-variant">
                <div class="flex items-center gap-2"><input type="checkbox" [checked]="cMeds()" disabled class="w-4 h-4 text-verified" /><span>Medications reviewed</span></div>
                <span class="text-xs font-mono">{{ cMeds() ? '✓' : 'Pending' }}</span>
              </div>
              <div class="flex items-center justify-between p-gutter-md rounded border border-light-outline-variant">
                <div class="flex items-center gap-2"><input type="checkbox" [checked]="cGuide()" disabled class="w-4 h-4 text-verified" /><span>Guidelines reviewed</span></div>
                <span class="text-xs font-mono">{{ cGuide() ? '✓' : 'Pending' }}</span>
              </div>
            </div>

            <p *ngIf="verifyErr()" class="text-xs text-red-flag">{{ verifyErr() }}</p>

            <button
              *ngIf="!isVerified()"
              type="button"
              [disabled]="!cDiet() || !cMeds() || !cGuide()"
              (click)="mobileVerify()"
              class="w-full inline-flex items-center justify-center gap-gutter-xs py-gutter-md px-gutter-lg rounded bg-light-primary text-white font-label text-label-lg disabled:opacity-50 cursor-pointer"
            >
              <span class="material-symbols-outlined text-title-md">check_circle</span>
              <span>Verify &amp; Activate Patient CareLoop</span>
            </button>

            <div *ngIf="isVerified()" class="rounded bg-verified-container border border-verified/20 p-gutter-md flex flex-col gap-gutter-sm">
              <div class="flex items-center justify-between"><span class="text-body-sm text-on-verified-container">Exported summary (Google Docs)</span><span class="material-symbols-outlined text-verified">check_circle</span></div>
              <div class="flex items-center justify-between"><span class="text-body-sm text-on-verified-container">Auto-pushed to Patient Calendar only</span><span class="material-symbols-outlined text-verified">check_circle</span></div>
              <div class="flex items-center justify-between"><span class="text-body-sm text-on-verified-container">Patient recovery portal activated</span><span class="material-symbols-outlined text-verified">check_circle</span></div>
              <button type="button" (click)="showWorkspaceModal.set(true)" class="mt-1 w-full py-2 rounded bg-light-primary text-white font-label text-xs cursor-pointer">
                Inspect Google Docs &amp; Patient Calendar Sync
              </button>
            </div>
          </article>
        </ng-container>
      </main>

      <!-- Workspace Inspector Modal on Mobile (Fixed Spacious Non-Collapsed Summary Box!) -->
      <div *ngIf="showWorkspaceModal()" class="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3">
        <div class="w-full max-w-md rounded-md bg-white p-4 flex flex-col gap-3 max-h-[90vh] overflow-y-auto shadow-xl">
          <div class="shrink-0 flex items-center justify-between border-b pb-2">
            <div class="flex flex-col">
              <span class="font-headline text-title-md">Docs &amp; Patient Calendar Sync</span>
              <span class="text-[11px] text-verified font-label">Target: Patient Calendar Only (Doctor Untouched)</span>
            </div>
            <button type="button" (click)="showWorkspaceModal.set(false)" class="w-8 h-8 rounded bg-light-surface-container-low cursor-pointer">✕</button>
          </div>

          <div class="shrink-0 flex flex-col gap-1">
            <span class="font-headline text-xs text-light-on-surface">Google Docs — Verified Clinical Summary</span>
            <div class="rounded-md border border-light-outline-variant bg-light-surface-container-low p-3.5 min-h-[220px] max-h-[290px] overflow-y-auto">
              <div class="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-light-on-surface">{{ detail()?.episode?.diet_rules?.workspace_sync?.summary_preview }}</div>
            </div>
          </div>

          <div class="shrink-0 flex flex-col gap-2">
            <span class="font-headline text-xs text-light-on-surface">Synced Patient Calendar Blocks</span>
            <div *ngFor="let ev of detail()?.episode?.diet_rules?.workspace_sync?.calendar_events || []" class="p-2.5 rounded border border-light-outline-variant bg-light-surface-container-lowest flex items-center justify-between gap-2 text-xs">
              <div class="flex-1 min-w-0 flex flex-col gap-0.5">
                <strong class="break-words">{{ ev.title }}</strong>
                <span class="font-mono text-[11px] text-light-on-surface-variant">{{ ev.schedule }} • {{ ev.recurrence }}</span>
                <span class="text-[11px] text-verified font-label">{{ ev.sync_status || 'Auto-Added to Patient Calendar ✓' }}</span>
              </div>
              <a [href]="ev.add_to_google_calendar_url" target="_blank" rel="noopener" class="shrink-0 ml-auto px-2.5 py-1.5 rounded bg-light-surface-container-low border border-light-outline-variant font-label text-[11px] whitespace-nowrap">Preview</a>
            </div>
          </div>
        </div>
      </div>

      <!-- Mobile Longitudinal History & Timeline Modal -->
      <div *ngIf="showMobileTimeline()" class="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3">
        <div class="w-full max-w-md rounded-md bg-white p-4 flex flex-col gap-3 max-h-[88vh] overflow-y-auto shadow-xl">
          <div class="flex items-center justify-between border-b pb-2">
            <span class="font-headline text-title-md">Longitudinal History &amp; Logs</span>
            <button type="button" (click)="showMobileTimeline.set(false)" class="w-8 h-8 rounded bg-light-surface-container-low cursor-pointer">✕</button>
          </div>
          <p class="text-xs text-light-on-surface-variant">
            Logs Pre-Visit Intakes, Clinic Check-Ins, Doctor Sign-Offs, and Recovery Logs across all clinics.
          </p>
          <div *ngFor="let item of detail()?.longitudinal_timeline || []" class="p-3 rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-1 text-xs">
            <div class="flex items-center justify-between font-mono">
              <strong>{{ item.title }}</strong>
              <span>{{ item.timestamp | date:'shortDate' }}</span>
            </div>
            <p class="font-body text-body-sm">{{ item.summary }}</p>
          </div>
        </div>
      </div>

      <nav class="sticky bottom-0 z-30 bg-light-surface-container-lowest border-t border-light-outline-variant px-gutter-lg py-gutter-sm grid grid-cols-3 gap-gutter-xs">
        <button type="button" (click)="activeTab.set('queue')" [class]="activeTab() === 'queue' ? 'flex flex-col items-center py-1 rounded bg-brand-teal-tint text-on-brand-teal-tint cursor-pointer' : 'flex flex-col items-center py-1 text-light-on-surface-variant cursor-pointer'">
          <span class="material-symbols-outlined text-title-md">groups</span><span class="font-label text-label-sm">Queue</span>
        </button>
        <button type="button" (click)="activeTab.set('consult')" [class]="activeTab() === 'consult' ? 'flex flex-col items-center py-1 rounded bg-brand-teal-tint text-on-brand-teal-tint cursor-pointer' : 'flex flex-col items-center py-1 text-light-on-surface-variant cursor-pointer'">
          <span class="material-symbols-outlined text-title-md">clinical_notes</span><span class="font-label text-label-sm">Consult</span>
        </button>
        <button type="button" (click)="activeTab.set('rx')" [class]="activeTab() === 'rx' ? 'flex flex-col items-center py-1 rounded bg-brand-teal-tint text-on-brand-teal-tint cursor-pointer' : 'flex flex-col items-center py-1 text-light-on-surface-variant cursor-pointer'">
          <span class="material-symbols-outlined text-title-md">prescriptions</span><span class="font-label text-label-sm">Rx &amp; Sign-Off</span>
        </button>
      </nav>
    </div>
  `
})
export class DoctorMobileComponent implements OnInit {
  readonly api = inject(CareLoopApiService);
  private readonly router = inject(Router);

  readonly rangeTabs = [
    { key: 'all' as const, label: 'All Patients' },
    { key: 'today' as const, label: 'Today' },
    { key: '7days' as const, label: '7 Days' },
    { key: 'range' as const, label: 'Time Range' }
  ];

  readonly sortOptions = [
    { key: 'triage_urgency', label: 'Triage Urgency' },
    { key: 'wait_time', label: 'Wait Time (Longest)' },
    { key: 'visit_date', label: 'Visit Date (Newest)' },
    { key: 'intake_pending', label: 'Intake Pending First' },
    { key: 'name_az', label: 'Name (A–Z)' }
  ];

  readonly activeTab = signal<'queue' | 'consult' | 'rx'>('queue');
  readonly rangeTab = signal<'all' | 'today' | '7days' | 'range'>('7days');
  readonly mobileDateFrom = signal<string>('2026-12-10');
  readonly mobileDateTo = signal<string>('2026-12-20');
  readonly sortBy = signal<string>('triage_urgency');
  readonly episodes = signal<EpisodeSummary[]>([]);
  readonly selectedEpisodeId = signal<string>('ep-rohan-001');
  readonly detail = signal<any>(null);
  readonly showProfileMenu = signal(false);
  readonly showNotifications = signal(false);
  readonly doctorNotifications = signal<any[]>([]);
  readonly showWorkspaceModal = signal(false);
  readonly showMobileTimeline = signal(false);
  readonly uploadingRx = signal(false);
  readonly verifyErr = signal('');
  readonly saveFeedback = signal('');

  readonly cDiet = signal(false);
  readonly cMeds = signal(false);
  readonly cGuide = signal(false);

  readonly searchQuery = signal<string>('');
  editableSubjective = '';
  editableMedications: any[] = [];
  editableGuidelines: string[] = [];
  medSchedules: any[] = [];
  dietSchedules: any[] = [];
  guideSchedules: any[] = [];

  appointmentDate = '2026-12-25';
  appointmentTime = '10:30';
  appointmentMode = 'In-Clinic OPD';
  appointmentNotes = 'Follow-up lab & vitals review with Dr. Sharma';

  readonly filteredEpisodes = computed(() => {
    const q = (this.searchQuery() || '').trim().toLowerCase();
    let list = this.episodes();
    if (this.rangeTab() === 'range') {
      const from = this.mobileDateFrom();
      const to = this.mobileDateTo();
      list = list.filter((e) => {
        const d = (e.created_at || '').slice(0, 10);
        return (!from || d >= from) && (!to || d <= to);
      });
    }
    if (!q) return list;
    return list.filter(
      (e) =>
        (e.patient_name || '').toLowerCase().includes(q) ||
        (e.uhid || '').toLowerCase().includes(q) ||
        (e.visit_reason || '').toLowerCase().includes(q) ||
        (e.chief_summary || '').toLowerCase().includes(q)
    );
  });

  readonly visitRoomEpisodes = computed(() =>
    this.filteredEpisodes().filter((e) => e.status !== 'ACTIVE_RECOVERY' && e.status !== 'DOCTOR_VERIFIED')
  );

  readonly verifiedEpisodes = computed(() =>
    this.filteredEpisodes().filter((e) => e.status === 'ACTIVE_RECOVERY' || e.status === 'DOCTOR_VERIFIED')
  );

  readonly isVerified = computed(() => {
    const d = this.detail();
    return Boolean(d?.episode?.status === 'ACTIVE_RECOVERY' && d?.soap_note?.is_doctor_verified);
  });

  readonly pastConditionsList = computed<string[]>(() => {
    const d = this.detail();
    const snapConds = d?.medical_context_snapshot?.longitudinal_summary?.chronic_conditions || [];
    const profileConds = d?.patient?.chronic_profile?.conditions || [];
    return Array.from(new Set([...snapConds, ...profileConds])).filter(
      (c: string) => Boolean(c) && c !== 'Outpatient evaluation'
    );
  });

  readonly priorMedicationsList = computed<string[]>(() => {
    const d = this.detail();
    const snapMeds = d?.medical_context_snapshot?.longitudinal_summary?.past_medications || [];
    const profileMeds = d?.patient?.chronic_profile?.medications || [];
    return Array.from(new Set([...snapMeds, ...profileMeds])).filter(
      (m: string) => Boolean(m) && m !== 'None documented'
    );
  });

  readonly currentIntakeClean = computed<string>(() => {
    const d = this.detail();
    const raw = String(
      this.editableSubjective ||
        d?.soap_note?.subjective ||
        d?.patient?.chronic_profile?.visit_reason ||
        'Pre-consultation intake pending.'
    );
    return raw.replace(/^\d{1,3}[MF]\s*\([^)]*\)\s*reports:\s*/i, '').trim();
  });

  readonly longitudinalTrendClean = computed<string>(() => {
    const d = this.detail();
    const raw = String(d?.medical_context_snapshot?.longitudinal_summary?.key_trends || '').trim();
    const cleaned = raw.replace(/^Combined Longitudinal Context\s*[—-][^.]*?\.\s*/i, '').trim();
    return cleaned || 'Baseline longitudinal history loaded across clinic visits.';
  });

  ngOnInit(): void {
    this.loadRoster();
    this.loadDetail(this.selectedEpisodeId());
  }

  loadRoster(): void {
    this.api.listDoctorEpisodes(this.sortBy(), this.rangeTab()).subscribe((res) => {
      this.episodes.set(res.episodes || []);
    });
    this.api.getDoctorNotifications().subscribe((res) => {
      this.doctorNotifications.set(res.notifications || []);
    });
  }

  jumpToRxReview(episodeId: string): void {
    this.showNotifications.set(false);
    this.selectedEpisodeId.set(episodeId);
    this.loadDetail(episodeId);
    this.activeTab.set('rx');
  }

  setRangeTab(tab: 'all' | 'today' | '7days' | 'range'): void {
    this.rangeTab.set(tab);
    this.loadRoster();
  }

  onSortChange(sortKey: string): void {
    this.sortBy.set(sortKey);
    this.loadRoster();
  }

  openPatient(id: string): void {
    this.selectedEpisodeId.set(id);
    this.loadDetail(id);
    this.activeTab.set('consult');
  }

  loadDetail(id: string): void {
    this.verifyErr.set('');
    this.api.getDoctorEpisodeDetail(id).subscribe((res) => {
      this.detail.set(res);
      this.editableSubjective = res.soap_note?.subjective || '';
      const firstRx = (res.prescriptions || [])[0];
      this.editableMedications = structuredClone(firstRx?.digitized_items || []);
      const dr = res.episode?.diet_rules || {};
      this.editableGuidelines = [...(dr.guidelines || [])];
      this.medSchedules = structuredClone(dr.medication_schedules || []);
      this.dietSchedules = structuredClone(dr.dietary_schedules || []);
      this.guideSchedules = structuredClone(dr.guidelines_schedules || []);

      const v = Boolean(res.episode?.status === 'ACTIVE_RECOVERY' && res.soap_note?.is_doctor_verified);
      if (!v) {
        if (!this.editableMedications.length) {
          this.editableMedications.push({
            medicine_name: '',
            dose: '',
            frequency: 'OD (Morning)',
            timing: '30 days',
            context_note: ''
          });
        }
        if (!this.editableGuidelines.length) {
          this.editableGuidelines.push('Balanced low-sodium home-cooked recovery diet');
        }
      }

      const appt = dr.followup_appointment || {};
      this.appointmentDate = appt.date || '2026-12-25';
      this.appointmentTime = appt.time || '10:30';
      this.appointmentMode = appt.mode || 'In-Clinic OPD';
      this.appointmentNotes = appt.notes || 'Follow-up lab & vitals review with Dr. Sharma';

      this.cDiet.set(v);
      this.cMeds.set(v);
      this.cGuide.set(v);
    });
  }

  unlockForEditing(): void {
    this.api.reopenEpisode(this.selectedEpisodeId()).subscribe(() => {
      this.loadRoster();
      this.loadDetail(this.selectedEpisodeId());
      this.flashSave('Plan unlocked — you can now edit medications, diet, and schedules.');
    });
  }

  addMedRow(): void {
    this.editableMedications = [
      ...this.editableMedications,
      {
        medicine_name: '',
        dose: '',
        frequency: 'OD (Morning)',
        timing: '30 days',
        context_note: 'As directed by physician'
      }
    ];
    this.cMeds.set(false);
  }

  removeMedRow(idx: number): void {
    this.editableMedications.splice(idx, 1);
    this.editableMedications = [...this.editableMedications];
    this.cMeds.set(false);
  }

  addDietRow(): void {
    this.editableGuidelines = [...this.editableGuidelines, ''];
    this.cDiet.set(false);
  }

  removeDietRow(idx: number): void {
    this.editableGuidelines.splice(idx, 1);
    this.editableGuidelines = [...this.editableGuidelines];
    this.cDiet.set(false);
  }

  addSchedule(kind: 'MED' | 'DIET' | 'GUIDE'): void {
    const base = {
      start_date: '2026-12-19',
      end_date: '2027-01-17',
      time_24h: '08:00',
      time_label: '08:00',
      recurrence_rule: 'DAILY',
      recurrence: 'DAILY • 2026-12-19 → 2027-01-17',
      linked_item: '',
      instruction: ''
    };
    if (kind === 'MED') {
      const m = this.editableMedications[0];
      base.linked_item = m && m.medicine_name ? `${m.medicine_name} ${m.dose}`.trim() : 'Morning Medication';
      base.instruction = base.linked_item;
      this.medSchedules = [...this.medSchedules, base];
    } else if (kind === 'DIET') {
      base.linked_item = this.editableGuidelines[0] || 'Low-GI home-cooked meal';
      base.instruction = base.linked_item;
      this.dietSchedules = [...this.dietSchedules, base];
    } else {
      base.linked_item = 'Morning BP & fasting glucose check';
      base.instruction = base.linked_item;
      this.guideSchedules = [...this.guideSchedules, base];
    }
    this.cGuide.set(false);
  }

  removeSchedule(kind: 'MED' | 'DIET' | 'GUIDE', idx: number): void {
    if (kind === 'MED') {
      this.medSchedules.splice(idx, 1);
      this.medSchedules = [...this.medSchedules];
    } else if (kind === 'DIET') {
      this.dietSchedules.splice(idx, 1);
      this.dietSchedules = [...this.dietSchedules];
    } else {
      this.guideSchedules.splice(idx, 1);
      this.guideSchedules = [...this.guideSchedules];
    }
    this.cGuide.set(false);
  }

  syncSched(s: any): void {
    s.time_label = s.time_24h || '08:00';
    s.recurrence = `${s.recurrence_rule || 'DAILY'} • ${s.start_date || ''} → ${s.end_date || ''}`;
    s.instruction = s.linked_item || '';
  }

  trackIdx(idx: number): number {
    return idx;
  }

  onRxUpload(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.uploadingRx.set(true);
    this.api.uploadPrescription(this.selectedEpisodeId(), 'DOCTOR', file).subscribe({
      next: () => {
        this.uploadingRx.set(false);
        this.loadDetail(this.selectedEpisodeId());
        this.flashSave('Prescription digitized with Gemini 4 Hydrogen');
      },
      error: () => this.uploadingRx.set(false)
    });
  }

  saveDraftEdits(): void {
    const dr = {
      ...(this.detail()?.episode?.diet_rules || {}),
      guidelines: this.editableGuidelines.filter((g) => g.trim().length > 0),
      medication_schedules: this.medSchedules,
      dietary_schedules: this.dietSchedules,
      guidelines_schedules: this.guideSchedules,
      followup_appointment: {
        date: this.appointmentDate,
        time: this.appointmentTime,
        mode: this.appointmentMode,
        notes: this.appointmentNotes
      }
    };
    this.api
      .updateDraftSoap(this.selectedEpisodeId(), {
        subjective: this.editableSubjective,
        digitized_items: this.editableMedications.filter((m) => (m.medicine_name || '').trim().length > 0),
        diet_rules: dr
      })
      .subscribe(() => {
        this.flashSave('Saved prescription, dietary rules & schedule edits ✓');
      });
  }

  mobileVerify(): void {
    if (!this.cDiet() || !this.cMeds() || !this.cGuide()) {
      this.verifyErr.set('Mark Medications, Diet, and Guidelines as reviewed first.');
      return;
    }
    const epId = this.selectedEpisodeId();
    const cleanMeds = this.editableMedications.filter((m) => (m.medicine_name || '').trim().length > 0);
    const dr = {
      ...(this.detail()?.episode?.diet_rules || {}),
      guidelines: this.editableGuidelines.filter((g) => g.trim().length > 0),
      medication_schedules: this.medSchedules,
      dietary_schedules: this.dietSchedules,
      guidelines_schedules: this.guideSchedules,
      followup_appointment: {
        date: this.appointmentDate,
        time: this.appointmentTime,
        mode: this.appointmentMode,
        notes: this.appointmentNotes
      }
    };
    this.api
      .verifyEpisode(epId, {
        diet_reviewed: true,
        medications_reviewed: true,
        guidelines_reviewed: true,
        subjective_override: this.editableSubjective,
        digitized_items_override: cleanMeds,
        diet_rules_override: dr,
        followup_appointment: dr.followup_appointment,
        followup_days: 7
      })
      .subscribe({
        next: () => {
          this.loadRoster();
          this.loadDetail(epId);
          this.showWorkspaceModal.set(true);
        },
        error: (err) => this.verifyErr.set(err?.error?.detail || 'Verification failed.')
      });
  }

  private flashSave(msg: string): void {
    this.saveFeedback.set(msg);
    setTimeout(() => this.saveFeedback.set(''), 3500);
  }

  switchToDesktop(): void {
    this.showProfileMenu.set(false);
    this.router.navigate(['/doctor']);
  }

  logout(): void {
    this.showProfileMenu.set(false);
    this.api.logout();
    this.router.navigate(['/login']);
  }
}
