import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { CareLoopApiService, EpisodeSummary } from '../services/careloop-api.service';

@Component({
  selector: 'app-doctor-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="min-h-screen flex flex-col bg-light-background text-light-on-background">
      <!-- Top Clinic Navigation Bar with Profile Login/Logout Menu -->
      <header class="sticky top-0 z-30 bg-light-surface-container-lowest border-b border-light-outline-variant px-gutter-xl py-gutter-md">
        <div class="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-gutter-lg">
          <div class="flex items-center gap-gutter-md">
            <div class="flex items-center justify-center w-9 h-9 rounded bg-brand-teal-tint text-brand-teal border border-light-primary-container">
              <span class="material-symbols-outlined text-headline-md">all_inclusive</span>
            </div>
            <div class="flex flex-col">
              <div class="flex items-center gap-gutter-sm">
                <span class="font-headline text-title-md text-light-on-surface">CareLoop AI</span>
                <span class="px-gutter-sm py-gutter-xs rounded-full bg-brand-teal-tint text-on-brand-teal-tint font-label text-label-sm">OPD Copilot</span>
              </div>
              <span class="font-body text-body-sm text-light-on-surface-variant">
                {{ detail()?.doctor?.clinic_name || 'CareLoop Multispecialty OPD • Mumbai' }}
              </span>
            </div>
          </div>

          <div class="relative flex items-center w-full max-w-md">
            <span class="material-symbols-outlined absolute left-3 text-light-outline text-title-md pointer-events-none">search</span>
            <input
              type="search"
              [ngModel]="searchQuery()"
              (ngModelChange)="searchQuery.set($event)"
              placeholder="Search patient name, UHID, or symptom..."
              class="w-full pl-10 pr-gutter-lg py-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:bg-light-surface-container-lowest focus:border-brand-teal focus:ring-1 focus:ring-brand-teal"
            />
          </div>

          <div class="flex items-center gap-gutter-md relative">
            <!-- Doctor Clinical Notifications Bell (e.g. Patient-Uploaded Handwritten Prescriptions!) -->
            <button
              type="button"
              (click)="showNotificationsPopover.set(!showNotificationsPopover())"
              aria-label="Clinical notifications"
              class="relative flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface cursor-pointer"
            >
              <span class="material-symbols-outlined text-title-md text-brand-teal">notifications</span>
              <span
                *ngIf="doctorNotifications().length"
                class="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-red-flag text-white font-mono text-[11px] flex items-center justify-center"
              >
                {{ doctorNotifications().length }}
              </span>
            </button>

            <div
              *ngIf="showNotificationsPopover()"
              class="absolute right-12 top-12 z-50 w-80 rounded-md bg-white border border-light-outline-variant shadow-xl p-gutter-md flex flex-col gap-gutter-sm"
            >
              <div class="flex items-center justify-between pb-gutter-xs border-b border-light-outline-variant">
                <span class="font-headline text-title-sm text-light-on-surface">Doctor Review Alerts</span>
                <span class="font-mono text-mono-sm text-brand-teal">{{ doctorNotifications().length }} pending</span>
              </div>
              <p *ngIf="!doctorNotifications().length" class="text-xs text-light-on-surface-variant py-2">
                No pending items awaiting review.
              </p>
              <div
                *ngFor="let n of doctorNotifications()"
                class="w-full rounded border border-follow-up/40 bg-follow-up-container p-2.5 flex flex-col gap-0.5"
              >
                <span class="font-headline text-xs text-on-follow-up-container">{{ n.patient_name }}</span>
                <span class="font-body text-xs text-on-follow-up-container">
                  {{ n.review_item || (n.type === 'INTAKE_SUBMITTED' ? 'Pre-Visit Intake Summary' : 'Uploaded Handwritten Prescription') }}
                </span>
              </div>
            </div>

            <div class="text-right hidden sm:block">
              <p class="font-headline text-title-sm text-light-on-surface">
                {{ api.currentUser()?.full_name || detail()?.doctor?.full_name || 'Dr. Ananya Sharma, MD' }}
              </p>
              <p class="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                Session Active • {{ filteredEpisodes().length }} in Roster
              </p>
            </div>
            <button
              type="button"
              (click)="showProfileMenu.set(!showProfileMenu())"
              aria-label="Open doctor profile menu"
              class="flex items-center justify-center w-9 h-9 rounded-full bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
            >
              DS
            </button>

            <div
              *ngIf="showProfileMenu()"
              class="absolute right-0 top-12 z-50 w-64 rounded-md bg-white border border-light-outline-variant shadow-xl p-gutter-md flex flex-col gap-gutter-sm"
            >
              <div class="pb-gutter-xs border-b border-light-outline-variant">
                <p class="font-headline text-title-sm text-light-on-surface">
                  {{ api.currentUser()?.full_name || 'Dr. Ananya Sharma, MD' }}
                </p>
                <p class="font-mono text-mono-sm text-light-on-surface-variant truncate">
                  {{ api.currentUser()?.email || 'dr.sharma@careloop.clinic' }}
                </p>
                <span class="mt-1 inline-block px-2 py-0.5 rounded-full bg-brand-teal-tint text-on-brand-teal-tint font-label text-label-sm">
                  DOCTOR PROFILE ONLY
                </span>
              </div>
              <button
                type="button"
                (click)="goToMobileView()"
                class="w-full text-left px-gutter-sm py-gutter-xs rounded hover:bg-light-surface-container-low font-label text-label-md text-light-on-surface flex items-center gap-2 cursor-pointer"
              >
                <span class="material-symbols-outlined text-title-sm">smartphone</span>
                <span>Doctor Mobile View</span>
              </button>
              <button
                type="button"
                (click)="logout()"
                class="w-full text-left px-gutter-sm py-gutter-xs rounded bg-red-flag-container text-on-red-flag-container font-label text-label-md flex items-center gap-2 cursor-pointer"
              >
                <span class="material-symbols-outlined text-title-sm">logout</span>
                <span>Log Out (Switch Account)</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <!-- Main 3-Pane Clinical Workspace -->
      <div class="flex-1 max-w-[1440px] w-full mx-auto grid grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)_325px] gap-gutter-xl p-page-margin items-start">

        <!-- ================= LEFT SIDEBAR ================= -->
        <aside aria-label="Scheduled Filters and Patient Roster" class="flex flex-col gap-gutter-md">
          <section class="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
            <div class="flex items-center justify-between gap-gutter-sm">
              <span class="inline-flex items-center gap-gutter-xs font-headline text-title-sm text-light-on-surface">
                <span class="material-symbols-outlined text-title-md text-brand-teal">calendar_month</span>
                <span>Scheduled</span>
              </span>
              <span class="px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container-low font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                {{ filteredEpisodes().length }} patients
              </span>
            </div>

            <div class="grid grid-cols-2 gap-gutter-xs p-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant">
              <button
                *ngFor="let tab of sidebarTabs"
                type="button"
                (click)="setRangeTab(tab.key)"
                [class]="rangeTab() === tab.key
                  ? 'px-gutter-sm py-gutter-xs rounded-sm bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer'
                  : 'px-gutter-sm py-gutter-xs rounded-sm text-light-on-surface-variant hover:text-light-on-surface font-label text-label-sm cursor-pointer'"
              >
                {{ tab.label }}
              </button>
            </div>

            <div *ngIf="rangeTab() === 'range'" class="grid grid-cols-2 gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant">
              <label class="flex flex-col gap-gutter-xs">
                <span class="font-label text-label-sm text-light-outline">From</span>
                <input type="date" [ngModel]="dateFrom()" (ngModelChange)="dateFrom.set($event)" class="w-full px-gutter-xs py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-sm" />
              </label>
              <label class="flex flex-col gap-gutter-xs">
                <span class="font-label text-label-sm text-light-outline">To</span>
                <input type="date" [ngModel]="dateTo()" (ngModelChange)="dateTo.set($event)" class="w-full px-gutter-xs py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-sm" />
              </label>
            </div>

            <div class="flex items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant">
              <button
                type="button"
                (click)="showSortPopover.set(!showSortPopover())"
                class="w-full inline-flex items-center justify-between px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant font-label text-label-sm text-light-on-surface cursor-pointer"
              >
                <span class="inline-flex items-center gap-gutter-xs">
                  <span class="material-symbols-outlined text-label-md text-brand-teal">sort</span>
                  <span>Sort: {{ activeSortLabel() }}</span>
                </span>
                <span class="material-symbols-outlined text-label-md">expand_more</span>
              </button>
            </div>

            <div *ngIf="showSortPopover()" class="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md shadow-sm flex flex-col gap-gutter-xs">
              <div class="flex items-center justify-between pb-gutter-xs border-b border-light-outline-variant">
                <span class="font-headline text-title-sm text-light-on-surface">Visit Room Sort Options</span>
                <span class="px-gutter-sm py-0.5 rounded-full bg-brand-teal-tint text-on-brand-teal-tint font-label text-label-sm">5 metrics</span>
              </div>
              <button
                *ngFor="let opt of sortOptions"
                type="button"
                (click)="selectSort(opt.key)"
                [class]="sortBy() === opt.key
                  ? 'w-full text-left flex items-start gap-gutter-sm p-gutter-sm rounded bg-brand-teal-tint border border-brand-teal cursor-pointer'
                  : 'w-full text-left flex items-start gap-gutter-sm p-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant hover:bg-light-surface-container cursor-pointer'"
              >
                <span class="material-symbols-outlined text-title-sm text-brand-teal mt-0.5">{{ opt.icon }}</span>
                <div class="flex flex-col">
                  <span class="font-headline text-title-sm text-light-on-surface">{{ opt.label }}</span>
                  <span class="font-body text-body-sm text-light-on-surface-variant">{{ opt.desc }}</span>
                </div>
              </button>
            </div>
          </section>

          <!-- Unified All Patients Roster -->
          <section
            *ngIf="rangeTab() === 'all'"
            class="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
          >
            <div class="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
              <div>
                <h2 class="font-headline text-title-md text-light-on-surface">All Patients</h2>
                <p class="font-body text-body-sm text-light-on-surface-variant">Unified roster • No bifurcation</p>
              </div>
              <span class="inline-flex items-center justify-center min-w-6 h-6 px-gutter-sm rounded-full bg-brand-teal-tint text-on-brand-teal-tint font-mono text-mono-sm tabular-nums">
                {{ filteredEpisodes().length }}
              </span>
            </div>

            <div class="flex flex-col gap-gutter-sm max-h-[600px] overflow-y-auto pr-gutter-xs">
              <button
                *ngFor="let ep of filteredEpisodes()"
                type="button"
                (click)="selectEpisode(ep.id)"
                [class]="selectedEpisodeId() === ep.id
                  ? 'w-full text-left rounded-md border border-brand-teal bg-brand-teal-tint p-gutter-md flex flex-col gap-gutter-xs cursor-pointer'
                  : 'w-full text-left rounded-md border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-xs cursor-pointer'"
              >
                <div class="flex items-start justify-between gap-gutter-sm">
                  <span class="font-headline text-title-sm text-light-on-surface">{{ ep.patient_name }}</span>
                  <span class="font-mono text-mono-sm text-light-on-surface-variant tabular-nums shrink-0">{{ ep.visit_slot }}</span>
                </div>
                <p class="font-body text-body-sm text-light-on-surface-variant">{{ ep.age_sex }} • UHID {{ ep.uhid }}</p>
                <div class="flex flex-wrap items-center gap-gutter-xs pt-gutter-xs">
                  <span
                    *ngIf="ep.is_urgent"
                    [title]="ep.urgent_reason || 'Urgent clinical review required'"
                    class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-red-flag-container text-on-red-flag-container font-label text-label-sm"
                  >
                    <span class="material-symbols-outlined text-label-md">warning</span>
                    <span>Urgent</span>
                  </span>
                  <span
                    *ngIf="ep.status === 'ACTIVE_RECOVERY' || ep.status === 'DOCTOR_VERIFIED'"
                    class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-verified-container text-on-verified-container font-label text-label-sm"
                  >
                    <span class="material-symbols-outlined text-label-md">verified</span>
                    <span>Doctor-Verified</span>
                  </span>
                  <span
                    *ngIf="!ep.is_urgent && ep.status === 'PENDING_DOCTOR_REVIEW'"
                    class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-follow-up-container text-on-follow-up-container font-label text-label-sm"
                  >
                    <span class="material-symbols-outlined text-label-md">schedule</span>
                    <span>Follow-up</span>
                  </span>
                  <span
                    *ngIf="ep.pending_patient_rx_review"
                    class="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded-full bg-follow-up-container text-on-follow-up-container border border-follow-up/40 font-label text-label-sm"
                  >
                    <span class="material-symbols-outlined text-label-md">notification_important</span>
                    <span>Patient Rx • Needs Review</span>
                  </span>
                  <span
                    [class]="ep.intake_complete
                      ? 'inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-verified-container text-on-verified-container font-label text-label-sm'
                      : 'inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-follow-up-container text-on-follow-up-container font-label text-label-sm'"
                  >
                    {{ ep.intake_complete ? 'Intake Complete' : 'Intake Pending' }}
                  </span>
                </div>
              </button>
            </div>
          </section>

          <ng-container *ngIf="rangeTab() !== 'all'">
            <section
              *ngFor="let grp of scheduledGroups()"
              class="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
            >
              <div class="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
                <div>
                  <h2 class="font-headline text-title-sm text-light-on-surface">{{ grp.title }}</h2>
                  <p class="font-body text-body-sm text-light-on-surface-variant">{{ grp.subtitle }}</p>
                </div>
                <span class="inline-flex items-center justify-center min-w-6 h-6 px-gutter-sm rounded-full bg-brand-teal-tint text-on-brand-teal-tint font-mono text-mono-sm tabular-nums">
                  {{ grp.items.length }}
                </span>
              </div>
              <div class="flex flex-col gap-gutter-sm">
                <button
                  *ngFor="let ep of grp.items"
                  type="button"
                  (click)="selectEpisode(ep.id)"
                  [class]="selectedEpisodeId() === ep.id
                    ? 'w-full text-left rounded-md border border-brand-teal bg-brand-teal-tint p-gutter-md flex flex-col gap-gutter-xs cursor-pointer'
                    : 'w-full text-left rounded-md border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-xs cursor-pointer'"
                >
                  <div class="flex items-start justify-between gap-gutter-sm">
                    <span class="font-headline text-title-sm text-light-on-surface">{{ ep.patient_name }}</span>
                    <span class="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{{ ep.visit_slot }}</span>
                  </div>
                  <p class="font-body text-xs text-light-on-surface-variant">{{ ep.visit_reason }}</p>
                  <div class="flex flex-wrap items-center gap-gutter-xs pt-gutter-xs">
                    <span *ngIf="ep.is_urgent" [title]="ep.urgent_reason || ''" class="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-red-flag-container text-on-red-flag-container font-label text-label-sm">
                      <span class="material-symbols-outlined text-label-md">warning</span> Urgent
                    </span>
                    <span *ngIf="ep.status === 'ACTIVE_RECOVERY'" class="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-verified-container text-on-verified-container font-label text-label-sm">
                      <span class="material-symbols-outlined text-label-md">verified</span> Doctor-Verified
                    </span>
                    <span *ngIf="ep.pending_patient_rx_review" class="inline-flex items-center gap-1 px-gutter-sm py-0.5 rounded-full bg-follow-up-container text-on-follow-up-container border border-follow-up/40 font-label text-label-sm">
                      <span class="material-symbols-outlined text-label-md">notification_important</span> Patient Rx • Review
                    </span>
                    <span [class]="ep.intake_complete ? 'px-gutter-sm py-0.5 rounded-full bg-verified-container text-on-verified-container font-label text-label-sm' : 'px-gutter-sm py-0.5 rounded-full bg-follow-up-container text-on-follow-up-container font-label text-label-sm'">
                      {{ ep.intake_complete ? 'Intake Complete' : 'Intake Pending' }}
                    </span>
                  </div>
                </button>
              </div>
            </section>
          </ng-container>
        </aside>

        <!-- ================= CENTER PANEL: CONSULTATION & CONTEXT ================= -->
        <main class="flex flex-col gap-gutter-lg min-w-0" *ngIf="detail() as d">
          <section class="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl shadow-sm flex flex-col gap-gutter-md">
            <div class="flex flex-wrap items-center justify-between gap-gutter-md">
              <div class="flex items-center gap-gutter-sm">
                <h1 class="font-headline text-headline-lg text-light-on-surface">{{ d.patient?.full_name }}</h1>
                <span class="font-mono text-mono-sm text-light-on-surface-variant">
                  ({{ d.patient?.chronic_profile?.age_sex }})
                </span>
              </div>
              <div class="flex flex-wrap items-center gap-gutter-sm">
                <span
                  *ngIf="d.episode?.is_urgent"
                  [title]="d.episode?.urgent_reason || ''"
                  class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-red-flag-container text-on-red-flag-container font-label text-label-sm"
                >
                  <span class="material-symbols-outlined text-label-md">warning</span>
                  <span>{{ d.episode?.urgent_reason || 'URGENT' }}</span>
                </span>
                <span
                  [class]="d.episode?.status === 'ACTIVE_RECOVERY'
                    ? 'px-gutter-md py-gutter-xs rounded-full bg-verified-container text-on-verified-container font-label text-label-sm'
                    : 'px-gutter-md py-gutter-xs rounded-full bg-brand-teal-tint text-on-brand-teal-tint font-label text-label-sm'"
                >
                  {{ d.episode?.status }}
                </span>
              </div>
            </div>

            <dl class="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md pt-gutter-md border-t border-light-outline-variant">
              <div class="flex flex-col gap-gutter-xs">
                <dt class="font-label text-label-sm text-light-outline">Patient ID</dt>
                <dd class="font-mono text-mono-md text-light-on-surface">UHID {{ d.patient?.chronic_profile?.uhid || d.patient?.id }}</dd>
              </div>
              <div class="flex flex-col gap-gutter-xs">
                <dt class="font-label text-label-sm text-light-outline">Scheduled</dt>
                <dd class="font-mono text-mono-md text-light-on-surface">{{ d.patient?.chronic_profile?.visit_slot || 'Today' }}</dd>
              </div>
              <div class="flex flex-col gap-gutter-xs">
                <dt class="font-label text-label-sm text-light-outline">Preferred Language</dt>
                <dd class="font-mono text-mono-md text-light-on-surface uppercase">{{ d.patient?.preferred_lang || 'en' }}</dd>
              </div>
              <div class="flex flex-col gap-gutter-xs">
                <dt class="font-label text-label-sm text-light-outline">Intake Source</dt>
                <dd class="font-body text-body-sm text-light-on-surface">Multimodal Audio + Lab OCR</dd>
              </div>
            </dl>
          </section>

          <!-- Patient-Uploaded Prescription Alert Banner (Name + Review Item Only, No Links!) -->
          <div
            *ngIf="d.episode?.diet_rules?.pending_patient_rx_review"
            class="rounded-md bg-follow-up-container border border-follow-up/50 p-gutter-md shadow-sm flex items-center gap-gutter-sm"
          >
            <span class="material-symbols-outlined text-title-md text-on-follow-up-container">notification_important</span>
            <div class="flex flex-col">
              <span class="font-headline text-title-sm text-on-follow-up-container">{{ d.patient?.full_name }}</span>
              <span class="font-body text-body-sm text-on-follow-up-container">Uploaded Handwritten Prescription</span>
            </div>
          </div>

          <article class="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
            <header class="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
              <div class="flex items-center gap-gutter-sm">
                <span class="inline-flex items-center justify-center w-6 h-6 rounded bg-brand-teal-tint text-on-brand-teal-tint font-label text-label-md">S</span>
                <h2 class="font-headline text-title-md text-light-on-surface">Intake Summary</h2>
              </div>
              <button
                *ngIf="!isVerified()"
                type="button"
                (click)="saveDraftSoap()"
                class="px-gutter-md py-1 rounded bg-light-surface-container-low hover:bg-light-surface-container border border-light-outline-variant font-label text-label-sm cursor-pointer"
              >
                Save Draft Edits
              </button>
            </header>

            <textarea
              rows="3"
              [(ngModel)]="editableSubjective"
              [disabled]="isVerified()"
              class="w-full rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-md font-body text-body-md text-light-on-surface focus:bg-white focus:border-brand-teal"
            ></textarea>

            <div class="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-headline text-title-sm text-light-on-surface">Uploaded Audio, Images &amp; Documents (Latest Submission)</h3>
                <span class="font-mono text-mono-sm text-light-on-surface-variant">{{ (d.latest_documents || []).length }} file(s)</span>
              </div>
              <p *ngIf="!(d.latest_documents || []).length" class="font-body text-xs text-light-on-surface-variant">
                No audio or document files attached in this latest intake submission.
              </p>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm" *ngIf="(d.latest_documents || []).length">
                <div
                  *ngFor="let doc of d.latest_documents"
                  class="flex items-center gap-gutter-sm p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low"
                >
                  <span class="material-symbols-outlined text-title-md text-brand-teal">
                    {{ doc.doc_type === 'VOICE_INTAKE_AUDIO' ? 'mic' : 'description' }}
                  </span>
                  <div class="flex flex-col min-w-0">
                    <span class="font-label text-label-md text-light-on-surface truncate">
                      {{ doc.extracted_metadata?.filename || doc.doc_type }}
                    </span>
                    <span class="font-mono text-mono-sm text-light-on-surface-variant truncate">
                      {{ doc.extracted_metadata?.subtitle || doc.storage_url }}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </article>

          <article class="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl shadow-sm flex flex-col gap-gutter-md">
            <header class="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
              <div class="flex items-center gap-gutter-sm">
                <span class="inline-flex items-center justify-center w-6 h-6 rounded bg-brand-teal-tint text-on-brand-teal-tint font-label text-label-md">A</span>
                <h2 class="font-headline text-title-md text-light-on-surface">Assessment — AI-Highlighted Red Flags &amp; What's Good</h2>
              </div>
              <span class="font-label text-label-sm text-light-on-surface-variant">Requires Clinician Review</span>
            </header>

            <div class="flex flex-col gap-gutter-sm">
              <div
                *ngFor="let rf of warningOrCriticalFlags()"
                [class]="rf.severity === 'CRITICAL'
                  ? 'rounded bg-red-flag-container border border-red-flag/20 p-gutter-md flex items-start gap-gutter-sm'
                  : 'rounded bg-follow-up-container border border-follow-up/20 p-gutter-md flex items-start gap-gutter-sm'"
              >
                <span
                  class="material-symbols-outlined text-title-md shrink-0"
                  [class.text-on-red-flag-container]="rf.severity === 'CRITICAL'"
                  [class.text-on-follow-up-container]="rf.severity !== 'CRITICAL'"
                >
                  {{ rf.severity === 'CRITICAL' ? 'warning' : 'schedule' }}
                </span>
                <div class="flex flex-col gap-0.5">
                  <span
                    class="font-headline text-title-sm"
                    [class.text-on-red-flag-container]="rf.severity === 'CRITICAL'"
                    [class.text-on-follow-up-container]="rf.severity !== 'CRITICAL'"
                  >
                    {{ rf.title }}
                  </span>
                  <p
                    class="font-body text-body-sm"
                    [class.text-on-red-flag-container]="rf.severity === 'CRITICAL'"
                    [class.text-on-follow-up-container]="rf.severity !== 'CRITICAL'"
                  >
                    {{ rf.detail }}
                  </p>
                </div>
              </div>
            </div>

            <div *ngIf="goodFlags().length" class="flex flex-col gap-gutter-xs pt-gutter-sm border-t border-light-outline-variant">
              <h3 class="font-headline text-title-sm text-light-on-surface">What's Good</h3>
              <div
                *ngFor="let gf of goodFlags()"
                class="rounded bg-verified-container border border-verified/20 p-gutter-md flex items-start gap-gutter-sm"
              >
                <span class="material-symbols-outlined text-title-md text-verified shrink-0">check_circle</span>
                <div class="flex flex-col gap-0.5">
                  <span class="font-headline text-title-sm text-on-verified-container">{{ gf.title }}</span>
                  <p class="font-body text-body-sm text-on-verified-container">{{ gf.detail }}</p>
                </div>
              </div>
            </div>
          </article>

          <!-- Structured Longitudinal Medical Context Card (White Card Surface — Below Assessment, Above Objective!) -->
          <article class="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl shadow-sm flex flex-col gap-gutter-md">
            <div class="flex flex-wrap items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
              <div class="flex items-center gap-gutter-sm">
                <span class="material-symbols-outlined text-title-md text-brand-teal">clinical_notes</span>
                <h2 class="font-headline text-title-md text-light-on-surface">Longitudinal Medical Context Card</h2>
              </div>
              <span class="px-2.5 py-0.5 rounded-full bg-brand-teal-tint text-on-brand-teal-tint font-mono text-xs">
                {{ d.medical_documents?.length || 0 }} historical doc(s)
              </span>
            </div>

            <!-- 2-Column Structured Grid: Chronic Conditions & Allergies | Prior Medications -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div class="rounded bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-1.5">
                <span class="font-label text-[11px] uppercase tracking-wider text-light-outline">Past Conditions &amp; Allergies</span>
                <div class="flex flex-wrap gap-1.5">
                  <span
                    *ngFor="let cond of pastConditionsList()"
                    class="px-2.5 py-0.5 rounded-full bg-white border border-light-outline-variant font-label text-xs text-light-on-surface"
                  >
                    {{ cond }}
                  </span>
                  <span *ngIf="!pastConditionsList().length" class="font-body text-xs text-light-on-surface-variant">
                    No prior chronic conditions documented
                  </span>
                  <span
                    *ngFor="let al of d.patient?.chronic_profile?.allergies || []"
                    class="px-2.5 py-0.5 rounded-full bg-red-flag-container text-on-red-flag-container font-label text-xs"
                  >
                    Allergy: {{ al }}
                  </span>
                </div>
              </div>

              <div class="rounded bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-1.5">
                <span class="font-label text-[11px] uppercase tracking-wider text-light-outline">Prior Medications</span>
                <div class="flex flex-wrap gap-1.5">
                  <span
                    *ngFor="let pm of priorMedicationsList()"
                    class="px-2.5 py-0.5 rounded-full bg-brand-teal-tint border border-light-primary-container font-mono text-xs text-on-brand-teal-tint"
                  >
                    {{ pm }}
                  </span>
                  <span *ngIf="!priorMedicationsList().length" class="font-body text-xs text-light-on-surface-variant">
                    None documented
                  </span>
                </div>
              </div>
            </div>

            <!-- Current Visit Intake + Clean Clinical Trend -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div class="rounded bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-1">
                <span class="font-label text-[11px] uppercase tracking-wider text-light-outline">Current Visit Intake</span>
                <p class="font-body text-sm text-light-on-surface leading-relaxed">
                  {{ currentIntakeClean() }}
                </p>
              </div>

              <div class="rounded bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-1">
                <span class="font-label text-[11px] uppercase tracking-wider text-light-outline">Longitudinal Trend</span>
                <p class="font-body text-sm text-light-on-surface leading-relaxed">
                  {{ longitudinalTrendClean() }}
                </p>
              </div>
            </div>
          </article>

          <article class="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl shadow-sm flex flex-col gap-gutter-md">
            <header class="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
              <div class="flex items-center gap-gutter-sm">
                <span class="inline-flex items-center justify-center w-6 h-6 rounded bg-brand-teal-tint text-on-brand-teal-tint font-label text-label-md">O</span>
                <h2 class="font-headline text-title-md text-light-on-surface">Objective — Extracted Lab Biomarkers &amp; Vitals</h2>
              </div>
              <span class="font-label text-label-sm text-light-on-surface-variant">Lab OCR + Clinic Triage</span>
            </header>

            <div class="w-full overflow-x-auto rounded border border-light-outline-variant">
              <table class="w-full text-left border-collapse">
                <thead class="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th class="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">Biomarker / Vital</th>
                    <th class="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">Observed</th>
                    <th class="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">Reference</th>
                    <th class="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">Date</th>
                    <th class="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">Source</th>
                    <th class="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">Flag</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-light-outline-variant">
                  <tr *ngFor="let bm of d.soap_note?.objective_biomarkers || []">
                    <td class="px-gutter-md py-gutter-sm font-headline text-title-sm text-light-on-surface">{{ bm.name }}</td>
                    <td class="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface">{{ bm.observed }}</td>
                    <td class="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface-variant">{{ bm.reference }}</td>
                    <td class="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface-variant">{{ bm.date }}</td>
                    <td class="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant">{{ bm.source }}</td>
                    <td class="px-gutter-md py-gutter-sm">
                      <span
                        [class]="bm.flag === 'Critical'
                          ? 'px-gutter-sm py-0.5 rounded-full bg-red-flag-container text-on-red-flag-container font-label text-label-sm'
                          : bm.flag === 'High' || bm.flag === 'Low'
                            ? 'px-gutter-sm py-0.5 rounded-full bg-follow-up-container text-on-follow-up-container font-label text-label-sm'
                            : 'px-gutter-sm py-0.5 rounded-full bg-verified-container text-on-verified-container font-label text-label-sm'"
                      >
                        {{ bm.flag }}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </article>

          <div class="flex items-center justify-between gap-gutter-md rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-xl py-gutter-md shadow-sm">
            <div class="flex items-center gap-gutter-sm">
              <span class="material-symbols-outlined text-title-md text-brand-teal">history</span>
              <span class="font-headline text-title-sm text-light-on-surface">
                Longitudinal History &amp; Recovery Logs ({{ d.longitudinal_timeline?.length || 0 }} entries across all doctors)
              </span>
            </div>
            <button
              type="button"
              (click)="showTimelineModal.set(true)"
              class="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-on-brand-teal-tint cursor-pointer"
            >
              <span class="material-symbols-outlined text-title-sm">timeline</span>
              <span>Show Complete Timeline</span>
            </button>
          </div>

          <!-- Prescription Card (Opens Stitch Screen 5 Popup Modal for Review & Section Sign-Off!) -->
          <section class="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl shadow-sm flex flex-col gap-gutter-md">
            <div class="flex flex-wrap items-center justify-between gap-gutter-md">
              <div class="flex items-center gap-gutter-sm">
                <h2 class="font-headline text-title-md text-light-on-surface">Prescription, Diet &amp; Schedules</h2>
                <span
                  *ngIf="editableMedications.length"
                  class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-verified-container text-on-verified-container font-label text-label-sm"
                >
                  Summary Ready ({{ editableMedications.length }} meds)
                </span>
              </div>
              <div class="flex flex-wrap items-center gap-gutter-sm">
                <button
                  type="button"
                  (click)="showPrescriptionPopup.set(true)"
                  class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-on-brand-teal-tint cursor-pointer"
                >
                  <span class="material-symbols-outlined text-title-sm">upload_file</span>
                  <span>Add Prescription Document</span>
                </button>
                <button
                  type="button"
                  (click)="showPrescriptionPopup.set(true)"
                  class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-brand-teal-tint text-on-brand-teal-tint border border-light-primary-container font-label text-label-md cursor-pointer"
                >
                  <span class="material-symbols-outlined text-title-sm">fact_check</span>
                  <span>{{ isVerified() ? 'View Verified Plan' : 'Review & Mark Sections' }}</span>
                </button>
              </div>
            </div>
            <p class="font-body text-body-sm text-light-on-surface-variant">
              Open the Prescription popup to edit medications, dietary rules, and calendar-linked schedules, and click <strong>Mark as Reviewed</strong> under each section to populate the Sign-Off Checklist.
            </p>
          </section>
        </main>

        <!-- ================= RIGHT SECTION: EDITABLE APPOINTMENT + SECTION-DRIVEN SIGN-OFF ================= -->
        <aside aria-label="Doctor Verification and Sign-Off" class="lg:sticky lg:top-[84px] flex flex-col gap-gutter-lg" *ngIf="detail() as d">
          <article class="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
            <header class="pb-gutter-md border-b border-light-outline-variant flex flex-col gap-gutter-xs">
              <div class="flex items-start justify-between gap-gutter-sm">
                <h2 class="font-headline text-title-md text-light-on-surface">Doctor Verification &amp; Sign-Off</h2>
                <span
                  [class]="editableMedications.length
                    ? 'inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-verified-container text-on-verified-container font-label text-label-sm shrink-0'
                    : 'inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-follow-up-container text-on-follow-up-container font-label text-label-sm shrink-0'"
                >
                  {{ editableMedications.length ? 'Rx Ready' : 'Rx Needed' }}
                </span>
              </div>
              <p class="font-body text-body-sm text-light-on-surface-variant">
                Each checklist item checks automatically only after you click <strong>Mark as Reviewed</strong> under its section in the Prescription &amp; Diet editor.
              </p>
            </header>

            <!-- Editable Follow-Up Appointment (Pre-Verify) -->
            <div class="rounded bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
              <div class="flex items-center justify-between">
                <span class="inline-flex items-center gap-1 font-headline text-title-sm text-light-on-surface">
                  <span class="material-symbols-outlined text-title-sm text-brand-teal">event</span>
                  <span>Follow-Up Appointment</span>
                </span>
                <span class="font-mono text-mono-sm text-light-on-surface-variant">
                  {{ isVerified() ? 'Locked' : 'Editable' }}
                </span>
              </div>

              <div class="grid grid-cols-2 gap-gutter-xs pt-1">
                <label class="flex flex-col gap-0.5">
                  <span class="font-label text-label-sm text-light-outline">Date</span>
                  <input type="date" [(ngModel)]="appointmentDate" [disabled]="isVerified()" class="px-2 py-1 rounded border border-light-outline-variant bg-white font-mono text-mono-sm disabled:opacity-70" />
                </label>
                <label class="flex flex-col gap-0.5">
                  <span class="font-label text-label-sm text-light-outline">Time</span>
                  <input type="time" [(ngModel)]="appointmentTime" [disabled]="isVerified()" class="px-2 py-1 rounded border border-light-outline-variant bg-white font-mono text-mono-sm disabled:opacity-70" />
                </label>
              </div>

              <label class="flex flex-col gap-0.5 pt-1">
                <span class="font-label text-label-sm text-light-outline">Visit Mode</span>
                <select [(ngModel)]="appointmentMode" [disabled]="isVerified()" class="px-2 py-1 rounded border border-light-outline-variant bg-white font-body text-body-sm disabled:opacity-70">
                  <option value="In-Clinic OPD">In-Clinic OPD</option>
                  <option value="Tele-Consult">Tele-Consult</option>
                </select>
              </label>

              <label class="flex flex-col gap-0.5 pt-1">
                <span class="font-label text-label-sm text-light-outline">Notes</span>
                <input type="text" [(ngModel)]="appointmentNotes" [disabled]="isVerified()" class="px-2 py-1 rounded border border-light-outline-variant bg-white font-body text-body-sm disabled:opacity-70" />
              </label>
            </div>

            <!-- Sign-Off Checklist (Strictly Driven by Section 'Mark as Reviewed' Buttons!) -->
            <div class="flex flex-col gap-gutter-sm">
              <span class="font-headline text-title-sm text-light-on-surface">Sign-Off Checklist</span>

              <button
                type="button"
                (click)="!isVerified() && showPrescriptionPopup.set(true)"
                [class]="checkDiet()
                  ? 'w-full text-left flex items-center justify-between p-gutter-md rounded border border-verified/40 bg-verified-container cursor-pointer'
                  : 'w-full text-left flex items-center justify-between p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low cursor-pointer'"
              >
                <div class="flex items-center gap-gutter-sm">
                  <input type="checkbox" [checked]="checkDiet()" disabled class="w-4 h-4 rounded-sm text-verified pointer-events-none" />
                  <span class="font-body text-body-md text-light-on-surface">Diet reviewed</span>
                </div>
                <span class="font-mono text-xs" [class.text-verified]="checkDiet()" [class.text-follow-up]="!checkDiet()">
                  {{ checkDiet() ? 'Reviewed ✓' : 'Open to review' }}
                </span>
              </button>

              <button
                type="button"
                (click)="!isVerified() && showPrescriptionPopup.set(true)"
                [class]="checkMeds()
                  ? 'w-full text-left flex items-center justify-between p-gutter-md rounded border border-verified/40 bg-verified-container cursor-pointer'
                  : 'w-full text-left flex items-center justify-between p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low cursor-pointer'"
              >
                <div class="flex items-center gap-gutter-sm">
                  <input type="checkbox" [checked]="checkMeds()" disabled class="w-4 h-4 rounded-sm text-verified pointer-events-none" />
                  <span class="font-body text-body-md text-light-on-surface">Medications reviewed</span>
                </div>
                <span class="font-mono text-xs" [class.text-verified]="checkMeds()" [class.text-follow-up]="!checkMeds()">
                  {{ checkMeds() ? 'Reviewed ✓' : 'Open to review' }}
                </span>
              </button>

              <button
                type="button"
                (click)="!isVerified() && showPrescriptionPopup.set(true)"
                [class]="checkGuidelines()
                  ? 'w-full text-left flex items-center justify-between p-gutter-md rounded border border-verified/40 bg-verified-container cursor-pointer'
                  : 'w-full text-left flex items-center justify-between p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low cursor-pointer'"
              >
                <div class="flex items-center gap-gutter-sm">
                  <input type="checkbox" [checked]="checkGuidelines()" disabled class="w-4 h-4 rounded-sm text-verified pointer-events-none" />
                  <span class="font-body text-body-md text-light-on-surface">Guidelines reviewed</span>
                </div>
                <span class="font-mono text-xs" [class.text-verified]="checkGuidelines()" [class.text-follow-up]="!checkGuidelines()">
                  {{ checkGuidelines() ? 'Reviewed ✓' : 'Open to review' }}
                </span>
              </button>
            </div>

            <!-- Signed-Off Emerald Confirmation Card + Google Docs & Calendar Inspector Trigger -->
            <div *ngIf="isVerified()" class="rounded bg-verified-container border border-verified/20 p-gutter-md flex flex-col gap-gutter-sm">
              <div class="flex items-center justify-between gap-gutter-sm">
                <span class="font-body text-body-sm text-on-verified-container">Exported summary (Google Docs)</span>
                <span class="material-symbols-outlined text-title-sm text-verified shrink-0">check_circle</span>
              </div>
              <div class="flex items-center justify-between gap-gutter-sm">
                <span class="font-body text-body-sm text-on-verified-container">Schedule pushed to Google Calendar</span>
                <span class="material-symbols-outlined text-title-sm text-verified shrink-0">check_circle</span>
              </div>
              <div class="flex items-center justify-between gap-gutter-sm">
                <span class="font-body text-body-sm text-on-verified-container">Patient recovery portal activated</span>
                <span class="material-symbols-outlined text-title-sm text-verified shrink-0">check_circle</span>
              </div>

              <button
                type="button"
                (click)="showWorkspaceModal.set(true)"
                class="mt-1 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-light-primary text-white font-label text-label-md hover:bg-on-brand-teal-tint cursor-pointer"
              >
                <span class="material-symbols-outlined text-sm">description</span>
                <span>Inspect Google Docs &amp; Calendar Sync</span>
              </button>
              <button
                type="button"
                (click)="reopenPlanForEditing()"
                class="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-white border border-light-outline-variant text-light-on-surface font-label text-xs cursor-pointer"
              >
                <span class="material-symbols-outlined text-sm">edit</span>
                <span>Unlock to Revise Prescription / Schedules</span>
              </button>
            </div>

            <!-- Pending Activation Primary Button -->
            <footer *ngIf="!isVerified()" class="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
              <p *ngIf="verifyError()" class="text-xs text-red-flag font-body">{{ verifyError() }}</p>
              <button
                type="button"
                [disabled]="verifying() || !allSectionsReviewed()"
                (click)="verifyAndActivate()"
                class="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-on-brand-teal-tint disabled:opacity-50 cursor-pointer"
              >
                <span class="material-symbols-outlined text-title-md">check_circle</span>
                <span>{{ verifying() ? 'Verifying & Syncing...' : 'Verify & Activate Patient CareLoop' }}</span>
              </button>
              <p *ngIf="!allSectionsReviewed()" class="text-xs text-light-on-surface-variant text-center">
                Mark Medications, Diet, and Guidelines as reviewed in the popup first.
              </p>
            </footer>
          </article>

          <div *ngIf="toastMessage()" class="rounded-md bg-light-on-surface text-white px-gutter-lg py-gutter-md shadow-sm flex items-center gap-gutter-sm">
            <span class="material-symbols-outlined text-title-md text-light-primary-container">task_alt</span>
            <span class="font-body text-body-sm">{{ toastMessage() }}</span>
          </div>
        </aside>
      </div>

      <!-- ================= POPUP: PRESCRIPTION, DIET, CALENDAR SCHEDULES & SECTION REVIEW BUTTONS ================= -->
      <div
        *ngIf="showPrescriptionPopup()"
        role="dialog"
        aria-modal="true"
        class="fixed inset-0 z-50 bg-light-on-surface/50 flex items-center justify-center p-gutter-lg overflow-y-auto"
      >
        <section class="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl shadow-xl flex flex-col gap-gutter-lg">
          <div class="flex flex-wrap items-center justify-between gap-gutter-md pb-gutter-sm border-b border-light-outline-variant">
            <div class="flex items-center gap-gutter-sm">
              <h2 class="font-headline text-headline-md text-light-on-surface">Prescription, Diet &amp; Calendar Schedules</h2>
              <span class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-verified-container text-on-verified-container font-label text-label-sm">
                {{ uploadingRx() ? 'Digitizing with Gemini...' : isVerified() ? 'Doctor-Verified' : 'Review Each Section Below' }}
              </span>
            </div>
            <div class="flex flex-wrap items-center gap-gutter-sm">
              <label
                *ngIf="!isVerified()"
                class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-on-brand-teal-tint cursor-pointer"
              >
                <span class="material-symbols-outlined text-title-sm">upload_file</span>
                <span>{{ uploadingRx() ? 'Uploading...' : 'Add Prescription Document' }}</span>
                <input type="file" accept=".pdf,image/*" (change)="onRxFileSelected($event)" class="sr-only" />
              </label>
              <button
                type="button"
                (click)="showPrescriptionPopup.set(false)"
                class="inline-flex items-center justify-center w-9 h-9 rounded bg-light-surface-container-low text-light-on-surface cursor-pointer"
              >
                <span class="material-symbols-outlined text-title-md">close</span>
              </button>
            </div>
          </div>

          <!-- SECTION 1: MEDICATIONS + MARK MEDICATIONS AS REVIEWED BUTTON -->
          <div class="rounded-md border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm bg-white">
            <div class="flex items-center justify-between gap-gutter-sm">
              <h3 class="font-headline text-title-sm text-light-on-surface">1. Draft Prescription Summary (Medications)</h3>
              <button
                *ngIf="!isVerified()"
                type="button"
                (click)="addMedicationRow()"
                class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low text-light-on-surface border border-light-outline-variant font-label text-label-sm cursor-pointer"
              >
                <span class="material-symbols-outlined text-label-md text-brand-teal">add</span>
                <span>Add Medication</span>
              </button>
            </div>

            <div class="flex flex-col gap-gutter-xs">
              <div
                *ngFor="let med of editableMedications; let i = index"
                class="flex flex-col gap-gutter-xs p-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest"
              >
                <div class="grid grid-cols-1 sm:grid-cols-[1.3fr_0.7fr_1fr_0.7fr_auto] gap-gutter-sm items-center">
                  <input type="text" [(ngModel)]="med.medicine_name" (ngModelChange)="onMedEdited()" [disabled]="isVerified()" placeholder="Medicine" class="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low font-headline text-title-sm" />
                  <input type="text" [(ngModel)]="med.dose" (ngModelChange)="onMedEdited()" [disabled]="isVerified()" placeholder="Dose" class="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-sm" />
                  <input type="text" [(ngModel)]="med.frequency" (ngModelChange)="onMedEdited()" [disabled]="isVerified()" placeholder="Frequency" class="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm" />
                  <input type="text" [(ngModel)]="med.timing" (ngModelChange)="onMedEdited()" [disabled]="isVerified()" placeholder="Duration" class="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-sm" />
                  <button *ngIf="!isVerified()" type="button" (click)="removeMedicationRow(i)" class="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:bg-red-flag-container hover:text-on-red-flag-container cursor-pointer">
                    <span class="material-symbols-outlined text-title-sm">delete</span>
                  </button>
                </div>
                <input
                  type="text"
                  [(ngModel)]="med.context_note"
                  (ngModelChange)="onMedEdited()"
                  [disabled]="isVerified()"
                  placeholder="Plain-language patient instruction"
                  class="w-full px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-white font-body text-xs text-light-on-surface-variant"
                />
              </div>
            </div>

            <div class="flex justify-end pt-gutter-xs border-t border-light-outline-variant" *ngIf="!isVerified()">
              <button
                type="button"
                (click)="checkMeds.set(!checkMeds())"
                [class]="checkMeds()
                  ? 'inline-flex items-center gap-1.5 px-4 py-2 rounded bg-verified text-white font-label text-label-md cursor-pointer'
                  : 'inline-flex items-center gap-1.5 px-4 py-2 rounded bg-light-primary text-white font-label text-label-md cursor-pointer'"
              >
                <span class="material-symbols-outlined text-sm">{{ checkMeds() ? 'verified' : 'check_circle' }}</span>
                <span>{{ checkMeds() ? '✓ Medications Reviewed (Checked in Sign-Off)' : 'Mark Medications as Reviewed' }}</span>
              </button>
            </div>
          </div>

          <!-- SECTION 2: DIETARY GUIDELINES + MARK DIET AS REVIEWED BUTTON -->
          <div class="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
            <div class="flex items-center justify-between gap-gutter-sm">
              <div class="flex items-center gap-gutter-xs">
                <span class="material-symbols-outlined text-title-sm text-brand-teal">restaurant</span>
                <h3 class="font-headline text-title-sm text-light-on-surface">2. Dietary Guidelines</h3>
              </div>
              <button
                *ngIf="!isVerified()"
                type="button"
                (click)="addDietGuideline()"
                class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-white text-light-on-surface border border-light-outline-variant font-label text-label-sm cursor-pointer"
              >
                <span class="material-symbols-outlined text-label-md text-brand-teal">add</span>
                <span>Add Guideline</span>
              </button>
            </div>

            <div class="flex flex-col gap-gutter-xs">
              <div *ngFor="let g of editableGuidelines; let gi = index; trackBy: trackByIndex" class="flex items-center gap-gutter-xs">
                <input
                  type="text"
                  [(ngModel)]="editableGuidelines[gi]"
                  (ngModelChange)="checkDiet.set(false)"
                  [disabled]="isVerified()"
                  class="w-full px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-white font-body text-body-sm"
                />
                <button *ngIf="!isVerified()" type="button" (click)="removeDietGuideline(gi)" class="w-8 h-8 rounded text-light-on-surface-variant hover:bg-red-flag-container hover:text-on-red-flag-container cursor-pointer">
                  <span class="material-symbols-outlined text-title-sm">delete</span>
                </button>
              </div>
            </div>

            <div class="flex justify-end pt-gutter-xs border-t border-light-outline-variant" *ngIf="!isVerified()">
              <button
                type="button"
                (click)="checkDiet.set(!checkDiet())"
                [class]="checkDiet()
                  ? 'inline-flex items-center gap-1.5 px-4 py-2 rounded bg-verified text-white font-label text-label-md cursor-pointer'
                  : 'inline-flex items-center gap-1.5 px-4 py-2 rounded bg-light-primary text-white font-label text-label-md cursor-pointer'"
              >
                <span class="material-symbols-outlined text-sm">{{ checkDiet() ? 'verified' : 'check_circle' }}</span>
                <span>{{ checkDiet() ? '✓ Diet Reviewed (Checked in Sign-Off)' : 'Mark Diet as Reviewed' }}</span>
              </button>
            </div>
          </div>

          <!-- SECTION 3: CALENDAR SCHEDULES (DATE/TIME/RECURRENCE + LINKED ITEM) + MARK GUIDELINES AS REVIEWED -->
          <div class="rounded-md border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-md bg-white">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-gutter-xs">
                <span class="material-symbols-outlined text-title-sm text-brand-teal">calendar_month</span>
                <h3 class="font-headline text-title-sm text-light-on-surface">
                  3. Calendar Schedules (Choose Date, Time, Recurrence &amp; Attached Medication / Diet / Guideline)
                </h3>
              </div>
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-3 gap-gutter-md">
              <!-- Medication Schedules -->
              <div class="rounded border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm bg-light-surface-container-lowest">
                <div class="flex items-center justify-between">
                  <span class="font-headline text-title-sm text-light-on-surface">Medication Schedules</span>
                  <button *ngIf="!isVerified()" type="button" (click)="addSchedule('MED')" class="px-2 py-0.5 rounded bg-brand-teal-tint text-on-brand-teal-tint text-xs font-label cursor-pointer">+ Add</button>
                </div>
                <div *ngFor="let s of medSchedules; let si = index" class="p-2.5 rounded border border-light-outline-variant bg-light-surface-container-low text-xs flex flex-col gap-1.5">
                  <div class="flex items-center justify-between gap-1">
                    <span class="font-label text-brand-teal">Attached Medication:</span>
                    <button *ngIf="!isVerified()" type="button" (click)="medSchedules.splice(si,1); checkGuidelines.set(false)" class="text-red-flag cursor-pointer">✕</button>
                  </div>
                  <select [(ngModel)]="s.linked_item" (ngModelChange)="syncScheduleSummary(s); checkGuidelines.set(false)" [disabled]="isVerified()" class="w-full px-2 py-1 rounded border border-light-outline-variant bg-white">
                    <option *ngFor="let m of editableMedications" [value]="m.medicine_name + ' ' + m.dose">
                      {{ m.medicine_name }} {{ m.dose }} ({{ m.frequency }})
                    </option>
                  </select>
                  <div class="grid grid-cols-2 gap-1">
                    <label class="flex flex-col"><span>Start</span><input type="date" [(ngModel)]="s.start_date" (ngModelChange)="syncScheduleSummary(s); checkGuidelines.set(false)" [disabled]="isVerified()" class="px-1.5 py-1 rounded border border-light-outline-variant bg-white font-mono" /></label>
                    <label class="flex flex-col"><span>End</span><input type="date" [(ngModel)]="s.end_date" (ngModelChange)="syncScheduleSummary(s); checkGuidelines.set(false)" [disabled]="isVerified()" class="px-1.5 py-1 rounded border border-light-outline-variant bg-white font-mono" /></label>
                  </div>
                  <div class="grid grid-cols-2 gap-1">
                    <label class="flex flex-col"><span>Time</span><input type="time" [(ngModel)]="s.time_24h" (ngModelChange)="syncScheduleSummary(s); checkGuidelines.set(false)" [disabled]="isVerified()" class="px-1.5 py-1 rounded border border-light-outline-variant bg-white font-mono" /></label>
                    <label class="flex flex-col"><span>Recurrence</span>
                      <select [(ngModel)]="s.recurrence_rule" (ngModelChange)="syncScheduleSummary(s); checkGuidelines.set(false)" [disabled]="isVerified()" class="px-1.5 py-1 rounded border border-light-outline-variant bg-white">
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
              <div class="rounded border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm bg-light-surface-container-lowest">
                <div class="flex items-center justify-between">
                  <span class="font-headline text-title-sm text-light-on-surface">Dietary Schedules</span>
                  <button *ngIf="!isVerified()" type="button" (click)="addSchedule('DIET')" class="px-2 py-0.5 rounded bg-brand-teal-tint text-on-brand-teal-tint text-xs font-label cursor-pointer">+ Add</button>
                </div>
                <div *ngFor="let s of dietSchedules; let di = index" class="p-2.5 rounded border border-light-outline-variant bg-light-surface-container-low text-xs flex flex-col gap-1.5">
                  <div class="flex items-center justify-between gap-1">
                    <span class="font-label text-brand-teal">Attached Diet Rule:</span>
                    <button *ngIf="!isVerified()" type="button" (click)="dietSchedules.splice(di,1); checkGuidelines.set(false)" class="text-red-flag cursor-pointer">✕</button>
                  </div>
                  <select [(ngModel)]="s.linked_item" (ngModelChange)="syncScheduleSummary(s); checkGuidelines.set(false)" [disabled]="isVerified()" class="w-full px-2 py-1 rounded border border-light-outline-variant bg-white">
                    <option *ngFor="let g of editableGuidelines" [value]="g">{{ g }}</option>
                  </select>
                  <div class="grid grid-cols-2 gap-1">
                    <label class="flex flex-col"><span>Start</span><input type="date" [(ngModel)]="s.start_date" (ngModelChange)="syncScheduleSummary(s); checkGuidelines.set(false)" [disabled]="isVerified()" class="px-1.5 py-1 rounded border border-light-outline-variant bg-white font-mono" /></label>
                    <label class="flex flex-col"><span>End</span><input type="date" [(ngModel)]="s.end_date" (ngModelChange)="syncScheduleSummary(s); checkGuidelines.set(false)" [disabled]="isVerified()" class="px-1.5 py-1 rounded border border-light-outline-variant bg-white font-mono" /></label>
                  </div>
                  <div class="grid grid-cols-2 gap-1">
                    <label class="flex flex-col"><span>Time</span><input type="time" [(ngModel)]="s.time_24h" (ngModelChange)="syncScheduleSummary(s); checkGuidelines.set(false)" [disabled]="isVerified()" class="px-1.5 py-1 rounded border border-light-outline-variant bg-white font-mono" /></label>
                    <label class="flex flex-col"><span>Recurrence</span>
                      <select [(ngModel)]="s.recurrence_rule" (ngModelChange)="syncScheduleSummary(s); checkGuidelines.set(false)" [disabled]="isVerified()" class="px-1.5 py-1 rounded border border-light-outline-variant bg-white">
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
              <div class="rounded border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm bg-light-surface-container-lowest">
                <div class="flex items-center justify-between">
                  <span class="font-headline text-title-sm text-light-on-surface">Guidelines Schedules</span>
                  <button *ngIf="!isVerified()" type="button" (click)="addSchedule('GUIDE')" class="px-2 py-0.5 rounded bg-brand-teal-tint text-on-brand-teal-tint text-xs font-label cursor-pointer">+ Add</button>
                </div>
                <div *ngFor="let s of guideSchedules; let gi = index" class="p-2.5 rounded border border-light-outline-variant bg-light-surface-container-low text-xs flex flex-col gap-1.5">
                  <div class="flex items-center justify-between gap-1">
                    <span class="font-label text-brand-teal">Attached Care Guideline:</span>
                    <button *ngIf="!isVerified()" type="button" (click)="guideSchedules.splice(gi,1); checkGuidelines.set(false)" class="text-red-flag cursor-pointer">✕</button>
                  </div>
                  <input type="text" [(ngModel)]="s.linked_item" (ngModelChange)="syncScheduleSummary(s); checkGuidelines.set(false)" [disabled]="isVerified()" placeholder="e.g. Morning BP & glucose check" class="w-full px-2 py-1 rounded border border-light-outline-variant bg-white" />
                  <div class="grid grid-cols-2 gap-1">
                    <label class="flex flex-col"><span>Start</span><input type="date" [(ngModel)]="s.start_date" (ngModelChange)="syncScheduleSummary(s); checkGuidelines.set(false)" [disabled]="isVerified()" class="px-1.5 py-1 rounded border border-light-outline-variant bg-white font-mono" /></label>
                    <label class="flex flex-col"><span>End</span><input type="date" [(ngModel)]="s.end_date" (ngModelChange)="syncScheduleSummary(s); checkGuidelines.set(false)" [disabled]="isVerified()" class="px-1.5 py-1 rounded border border-light-outline-variant bg-white font-mono" /></label>
                  </div>
                  <div class="grid grid-cols-2 gap-1">
                    <label class="flex flex-col"><span>Time</span><input type="time" [(ngModel)]="s.time_24h" (ngModelChange)="syncScheduleSummary(s); checkGuidelines.set(false)" [disabled]="isVerified()" class="px-1.5 py-1 rounded border border-light-outline-variant bg-white font-mono" /></label>
                    <label class="flex flex-col"><span>Recurrence</span>
                      <select [(ngModel)]="s.recurrence_rule" (ngModelChange)="syncScheduleSummary(s); checkGuidelines.set(false)" [disabled]="isVerified()" class="px-1.5 py-1 rounded border border-light-outline-variant bg-white">
                        <option value="DAILY">Daily</option>
                        <option value="TWICE_DAILY">Twice Daily</option>
                        <option value="WEEKLY">Weekly</option>
                        <option value="ONCE">One-Time</option>
                      </select>
                    </label>
                  </div>
                </div>
              </div>
            </div>

            <div class="flex justify-end pt-gutter-xs border-t border-light-outline-variant" *ngIf="!isVerified()">
              <button
                type="button"
                (click)="checkGuidelines.set(!checkGuidelines())"
                [class]="checkGuidelines()
                  ? 'inline-flex items-center gap-1.5 px-4 py-2 rounded bg-verified text-white font-label text-label-md cursor-pointer'
                  : 'inline-flex items-center gap-1.5 px-4 py-2 rounded bg-light-primary text-white font-label text-label-md cursor-pointer'"
              >
                <span class="material-symbols-outlined text-sm">{{ checkGuidelines() ? 'verified' : 'check_circle' }}</span>
                <span>{{ checkGuidelines() ? '✓ Guidelines & Schedules Reviewed (Checked in Sign-Off)' : 'Mark Guidelines as Reviewed' }}</span>
              </button>
            </div>
          </div>

          <div class="flex items-center justify-between gap-gutter-sm pt-gutter-md border-t border-light-outline-variant">
            <span class="font-mono text-xs text-light-on-surface-variant">
              Reviewed Status: Meds {{ checkMeds() ? '✓' : '○' }} • Diet {{ checkDiet() ? '✓' : '○' }} • Guidelines {{ checkGuidelines() ? '✓' : '○' }}
            </span>
            <button
              type="button"
              (click)="savePopupChanges()"
              class="inline-flex items-center gap-gutter-xs px-gutter-xl py-gutter-sm rounded bg-light-primary text-white font-label text-label-lg cursor-pointer"
            >
              <span class="material-symbols-outlined text-title-sm">check</span>
              <span>{{ isVerified() ? 'Close' : 'Save & Return to Sign-Off' }}</span>
            </button>
          </div>
        </section>
      </div>

      <!-- ================= GOOGLE DOCS & GOOGLE CALENDAR INTEGRATION INSPECTOR MODAL ================= -->
      <div
        *ngIf="showWorkspaceModal()"
        class="fixed inset-0 z-50 bg-light-on-surface/50 flex items-center justify-center p-gutter-lg overflow-y-auto"
      >
        <div class="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-md bg-white border border-light-outline-variant shadow-xl p-gutter-xl flex flex-col gap-gutter-lg">
          <header class="flex items-center justify-between border-b border-light-outline-variant pb-gutter-md">
            <div>
              <h2 class="font-headline text-headline-md text-light-on-surface">
                Google Docs &amp; Google Calendar Integration
              </h2>
              <p class="text-body-sm text-light-on-surface-variant">
                Mode: <strong>{{ workspaceReceipt()?.mode === 'live_google_workspace' ? 'Live OAuth 2.0 Connected' : 'Interactive Preview + 1-Click Calendar Links' }}</strong>
              </p>
            </div>
            <button type="button" (click)="showWorkspaceModal.set(false)" class="w-9 h-9 rounded bg-light-surface-container-low flex items-center justify-center cursor-pointer">
              <span class="material-symbols-outlined">close</span>
            </button>
          </header>

          <!-- 1. Google Docs Printable SOAP & Discharge Summary -->
          <section class="rounded border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm bg-light-surface-container-low">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="material-symbols-outlined text-brand-teal">article</span>
                <h3 class="font-headline text-title-sm text-light-on-surface">Google Docs API — Formatted Clinical Summary</h3>
              </div>
              <div class="flex items-center gap-2">
                <a
                  *ngIf="workspaceReceipt()?.mode === 'live_google_workspace' && workspaceReceipt()?.google_doc_url"
                  [href]="workspaceReceipt()?.google_doc_url"
                  target="_blank"
                  rel="noopener"
                  class="px-3 py-1 rounded bg-light-primary text-white text-xs font-label"
                >
                  Open Live Google Doc ↗
                </a>
                <button
                  type="button"
                  (click)="printDocSummary()"
                  class="px-3 py-1 rounded bg-white border border-light-outline-variant text-xs font-label cursor-pointer"
                >
                  Print / Save PDF
                </button>
              </div>
            </div>
            <pre class="whitespace-pre-wrap rounded bg-white border border-light-outline-variant p-gutter-md font-mono text-xs text-light-on-surface max-h-56 overflow-y-auto">{{ workspaceReceipt()?.summary_preview }}</pre>
          </section>

          <!-- 2. Google Calendar Synced Events (Targeted Strictly to Patient's Calendar ONLY!) -->
          <section class="rounded border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="material-symbols-outlined text-brand-teal">calendar_month</span>
                <h3 class="font-headline text-title-sm text-light-on-surface">
                  Google Calendar Auto-Sync — Patient Calendar Only ({{ workspaceReceipt()?.patient_calendar_email || detail()?.patient?.phone_or_email }})
                </h3>
              </div>
              <span class="px-2.5 py-0.5 rounded-full bg-verified-container text-on-verified-container font-label text-xs">
                Auto-Pushed Directly to Patient Calendar ✓ (Doctor Calendar Untouched)
              </span>
            </div>
            <div class="flex flex-col gap-2">
              <div
                *ngFor="let ev of workspaceReceipt()?.calendar_events || []"
                class="p-3 rounded border border-light-outline-variant bg-light-surface-container-lowest flex items-center justify-between gap-4"
              >
                <div class="flex-1 min-w-0 flex flex-col gap-0.5">
                  <span class="font-headline text-title-sm text-light-on-surface break-words">{{ ev.title }}</span>
                  <span class="font-mono text-xs text-light-on-surface-variant">{{ ev.schedule }} • {{ ev.recurrence }}</span>
                  <span class="font-label text-[11px] text-verified">{{ ev.target_calendar || 'Patient Calendar Only' }} — {{ ev.sync_status || 'Auto-Synced' }}</span>
                </div>
                <a
                  [href]="ev.add_to_google_calendar_url"
                  target="_blank"
                  rel="noopener"
                  class="shrink-0 ml-auto inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-label text-xs whitespace-nowrap"
                >
                  <span class="material-symbols-outlined text-sm">visibility</span>
                  <span>Preview Block</span>
                </a>
              </div>
            </div>
          </section>
        </div>
      </div>

      <!-- Complete Visit & Recovery Timeline Modal -->
      <div
        *ngIf="showTimelineModal()"
        class="fixed inset-0 z-50 bg-light-on-surface/50 flex items-center justify-center p-gutter-lg"
      >
        <div class="w-full max-w-2xl rounded-md bg-white border border-light-outline-variant shadow-xl flex flex-col max-h-[80vh]">
          <header class="flex items-center justify-between p-gutter-xl border-b border-light-outline-variant">
            <div>
              <h2 class="font-headline text-headline-md text-light-on-surface">Longitudinal History &amp; Recovery Logs</h2>
              <p class="text-body-sm text-light-on-surface-variant">{{ detail()?.patient?.full_name }}</p>
            </div>
            <button type="button" (click)="showTimelineModal.set(false)" class="w-9 h-9 rounded bg-light-surface-container-low flex items-center justify-center cursor-pointer">
              <span class="material-symbols-outlined">close</span>
            </button>
          </header>
          <div class="p-gutter-xl overflow-y-auto flex flex-col gap-gutter-sm">
            <p class="text-xs text-light-on-surface-variant pb-1 border-b border-light-outline-variant">
              Logs Pre-Visit Intakes, Clinic Visit Check-Ins, Doctor Sign-Offs, and Post-Discharge Recovery Logs chronologically across all clinic doctors.
            </p>
            <p *ngIf="!detail()?.longitudinal_timeline?.length" class="text-body-sm text-light-on-surface-variant">
              No intakes, check-ins, sign-offs, or recovery logs recorded yet for this patient.
            </p>
            <div
              *ngFor="let item of detail()?.longitudinal_timeline"
              [class]="item.verdict === 'RED' || item.verdict === 'URGENT'
                ? 'p-3.5 rounded border border-red-flag/30 bg-red-flag-container flex flex-col gap-1'
                : item.verdict === 'AMBER' || item.entry_type === 'PATIENT_INTAKE'
                  ? 'p-3.5 rounded border border-follow-up/30 bg-follow-up-container flex flex-col gap-1'
                  : item.entry_type === 'DOCTOR_VERIFIED_VISIT'
                    ? 'p-3.5 rounded border border-brand-teal/40 bg-brand-teal-tint/40 flex flex-col gap-1'
                    : 'p-3.5 rounded border border-verified/30 bg-verified-container flex flex-col gap-1'"
            >
              <div class="flex items-center justify-between text-xs font-mono">
                <span class="font-bold">{{ item.title }} ({{ item.verdict }})</span>
                <span>{{ item.timestamp | date:'short' }}</span>
              </div>
              <p class="text-body-sm">{{ item.summary }}</p>
              <p *ngIf="item.medications?.length" class="text-xs font-mono text-on-brand-teal-tint">
                Verified Rx: {{ item.medications.join(' • ') }}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  `
})
export class DoctorDashboardComponent implements OnInit {
  readonly api = inject(CareLoopApiService);
  private readonly router = inject(Router);

  readonly sidebarTabs = [
    { key: 'all' as const, label: 'All Patients' },
    { key: 'today' as const, label: 'Today' },
    { key: '7days' as const, label: '7 Days' },
    { key: 'range' as const, label: 'Time Range' }
  ];

  readonly sortOptions = [
    { key: 'triage_urgency', label: 'Triage Urgency', desc: 'Urgent cases first, then Follow-up, then Verified', icon: 'priority_high' },
    { key: 'wait_time', label: 'Wait Time (Longest)', desc: 'Longest waiting patients at the top', icon: 'schedule' },
    { key: 'visit_date', label: 'Visit Date (Newest)', desc: 'Most recent clinic visits first', icon: 'calendar_today' },
    { key: 'intake_pending', label: 'Intake Pending First', desc: 'Surfaces incomplete intakes for quick follow-up', icon: 'pending_actions' },
    { key: 'name_az', label: 'Name (A–Z)', desc: 'Alphabetical patient lookup', icon: 'sort_by_alpha' }
  ];

  readonly rangeTab = signal<'all' | 'today' | '7days' | 'range'>('all');
  readonly dateFrom = signal<string>('2026-12-10');
  readonly dateTo = signal<string>('2026-12-20');
  readonly sortBy = signal<string>('triage_urgency');
  readonly showSortPopover = signal(false);
  readonly showProfileMenu = signal(false);
  readonly showNotificationsPopover = signal(false);
  readonly doctorNotifications = signal<any[]>([]);
  readonly episodes = signal<EpisodeSummary[]>([]);
  readonly selectedEpisodeId = signal<string>('ep-rohan-001');
  readonly detail = signal<any>(null);

  readonly showPrescriptionPopup = signal(false);
  readonly showTimelineModal = signal(false);
  readonly showWorkspaceModal = signal(false);
  readonly uploadingRx = signal(false);
  readonly verifying = signal(false);
  readonly verifyError = signal('');
  readonly toastMessage = signal('');

  // Section-review signals: ONLY set via each section's 'Mark as Reviewed' button!
  readonly checkDiet = signal(false);
  readonly checkMeds = signal(false);
  readonly checkGuidelines = signal(false);
  readonly allSectionsReviewed = computed(() => this.checkDiet() && this.checkMeds() && this.checkGuidelines());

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
  appointmentNotes = 'Follow-up ECG, BP & Fasting Blood Glucose review with Dr. Sharma';

  readonly workspaceReceipt = computed(() => this.detail()?.episode?.diet_rules?.workspace_sync || null);

  readonly filteredEpisodes = computed(() => {
    const q = (this.searchQuery() || '').trim().toLowerCase();
    let list = this.episodes();
    if (this.rangeTab() === 'range') {
      const from = this.dateFrom();
      const to = this.dateTo();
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

  readonly scheduledGroups = computed(() => {
    const all = this.filteredEpisodes();
    return [
      {
        title: 'Visit Room',
        subtitle: 'Arrived • Triage & intake status',
        items: all.filter((e) => e.room_group === 'VISIT_ROOM' && e.status !== 'ACTIVE_RECOVERY')
      },
      {
        title: 'Doctor-Verified Visits',
        subtitle: 'CareLoop active • Signed off',
        items: all.filter((e) => e.status === 'ACTIVE_RECOVERY' || e.status === 'DOCTOR_VERIFIED')
      },
      {
        title: 'Awaiting Arrival',
        subtitle: 'Scheduled',
        items: all.filter((e) => e.room_group === 'AWAITING_ARRIVAL' && e.status !== 'ACTIVE_RECOVERY')
      }
    ];
  });

  readonly activeSortLabel = computed(
    () => this.sortOptions.find((o) => o.key === this.sortBy())?.label || 'Triage Urgency'
  );

  readonly warningOrCriticalFlags = computed(() =>
    (this.detail()?.soap_note?.red_flags || []).filter((f: any) => f.severity !== 'GOOD')
  );

  readonly goodFlags = computed(() =>
    (this.detail()?.soap_note?.red_flags || []).filter((f: any) => f.severity === 'GOOD')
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
    this.loadNotifications();
    this.selectEpisode(this.selectedEpisodeId());
  }

  loadNotifications(): void {
    this.api.getDoctorNotifications().subscribe({
      next: (res) => this.doctorNotifications.set(res.notifications || [])
    });
  }

  openNotificationEpisode(episodeId: string): void {
    this.showNotificationsPopover.set(false);
    this.selectEpisode(episodeId);
    this.showPrescriptionPopup.set(true);
  }

  loadRoster(): void {
    this.api.listDoctorEpisodes(this.sortBy(), this.rangeTab()).subscribe({
      next: (res) => this.episodes.set(res.episodes || [])
    });
    this.loadNotifications();
  }

  setRangeTab(tab: 'all' | 'today' | '7days' | 'range'): void {
    this.rangeTab.set(tab);
    this.loadRoster();
  }

  selectSort(key: string): void {
    this.sortBy.set(key);
    this.showSortPopover.set(false);
    this.loadRoster();
  }

  selectEpisode(episodeId: string): void {
    this.selectedEpisodeId.set(episodeId);
    this.verifyError.set('');
    this.api.getDoctorEpisodeDetail(episodeId).subscribe({
      next: (res) => {
        this.detail.set(res);
        this.editableSubjective = res.soap_note?.subjective || '';
        const firstRx = (res.prescriptions || [])[0];
        this.editableMedications = structuredClone(firstRx?.digitized_items || []);
        const dr = res.episode?.diet_rules || {};
        this.editableGuidelines = [...(dr.guidelines || [])];
        this.medSchedules = structuredClone(dr.medication_schedules || []);
        this.dietSchedules = structuredClone(dr.dietary_schedules || []);
        this.guideSchedules = structuredClone(dr.guidelines_schedules || []);

        const appt = dr.followup_appointment || {};
        this.appointmentDate = appt.date || '2026-12-25';
        this.appointmentTime = appt.time || '10:30';
        this.appointmentMode = appt.mode || 'In-Clinic OPD';
        this.appointmentNotes = appt.notes || 'Follow-up lab & vitals review with Dr. Sharma';

        const verified = Boolean(res.episode?.status === 'ACTIVE_RECOVERY' && res.soap_note?.is_doctor_verified);
        this.checkDiet.set(verified);
        this.checkMeds.set(verified);
        this.checkGuidelines.set(verified);
      }
    });
  }

  onMedEdited(): void {
    this.checkMeds.set(false);
  }

  addMedicationRow(): void {
    this.editableMedications.push({
      medicine_name: '',
      dose: '',
      frequency: 'OD (Morning)',
      timing: '30 days',
      context_note: 'As directed by physician'
    });
    this.checkMeds.set(false);
  }

  removeMedicationRow(idx: number): void {
    this.editableMedications.splice(idx, 1);
    this.checkMeds.set(false);
  }

  addDietGuideline(): void {
    this.editableGuidelines.push('New Indian clinical dietary rule');
    this.checkDiet.set(false);
  }

  removeDietGuideline(idx: number): void {
    this.editableGuidelines.splice(idx, 1);
    this.checkDiet.set(false);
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
      base.linked_item = m ? `${m.medicine_name} ${m.dose}` : 'Medication';
      base.instruction = base.linked_item;
      this.medSchedules.push(base);
    } else if (kind === 'DIET') {
      base.linked_item = this.editableGuidelines[0] || 'Dietary rule';
      base.instruction = base.linked_item;
      this.dietSchedules.push(base);
    } else {
      base.linked_item = 'Morning BP & fasting glucose check';
      base.instruction = base.linked_item;
      this.guideSchedules.push(base);
    }
    this.checkGuidelines.set(false);
  }

  syncScheduleSummary(s: any): void {
    s.time_label = s.time_24h || '08:00';
    s.recurrence = `${s.recurrence_rule || 'DAILY'} • ${s.start_date || ''} → ${s.end_date || ''}`;
    s.instruction = s.linked_item || s.instruction || '';
  }

  trackByIndex(idx: number): number {
    return idx;
  }

  onRxFileSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.uploadingRx.set(true);
    this.api.uploadPrescription(this.selectedEpisodeId(), 'DOCTOR', file).subscribe({
      next: (res) => {
        this.uploadingRx.set(false);
        this.editableMedications = structuredClone(res.prescription?.digitized_items || []);
        this.editableGuidelines = [...(res.diet_rules?.guidelines || [])];
        this.medSchedules = structuredClone(res.diet_rules?.medication_schedules || []);
        this.dietSchedules = structuredClone(res.diet_rules?.dietary_schedules || []);
        this.guideSchedules = structuredClone(res.diet_rules?.guidelines_schedules || []);
        this.checkMeds.set(false);
        this.checkDiet.set(false);
        this.checkGuidelines.set(false);
        this.flashToast('Prescription digitized with Gemini 4 Hydrogen — review each section below');
      },
      error: (err) => {
        this.uploadingRx.set(false);
        this.flashToast(err?.error?.detail || 'Prescription upload failed');
      }
    });
  }

  private buildUpdatedDietRules(): any {
    return {
      ...(this.detail()?.episode?.diet_rules || {}),
      guidelines: this.editableGuidelines,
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
  }

  saveDraftSoap(): void {
    this.api
      .updateDraftSoap(this.selectedEpisodeId(), {
        subjective: this.editableSubjective,
        digitized_items: this.editableMedications,
        diet_rules: this.buildUpdatedDietRules()
      })
      .subscribe({
        next: () => this.flashToast('Draft SOAP, prescription, dietary rules & schedules saved')
      });
  }

  savePopupChanges(): void {
    if (!this.isVerified()) {
      this.saveDraftSoap();
    }
    this.showPrescriptionPopup.set(false);
  }

  verifyAndActivate(): void {
    if (!this.allSectionsReviewed()) {
      this.verifyError.set('Mark Medications, Diet, and Guidelines as reviewed under each section first.');
      return;
    }
    if (!this.editableMedications.length) {
      this.verifyError.set('Please add or upload a prescription before activating CareLoop.');
      return;
    }
    this.verifyError.set('');
    this.verifying.set(true);
    const updatedDietRules = this.buildUpdatedDietRules();

    this.api
      .verifyEpisode(this.selectedEpisodeId(), {
        diet_reviewed: this.checkDiet(),
        medications_reviewed: this.checkMeds(),
        guidelines_reviewed: this.checkGuidelines(),
        subjective_override: this.editableSubjective,
        digitized_items_override: this.editableMedications,
        diet_rules_override: updatedDietRules,
        followup_appointment: updatedDietRules.followup_appointment,
        followup_days: 7
      })
      .subscribe({
        next: () => {
          this.verifying.set(false);
          this.flashToast('CareLoop Verified! Google Docs & Calendar synced.');
          this.loadRoster();
          this.selectEpisode(this.selectedEpisodeId());
          this.showWorkspaceModal.set(true);
        },
        error: (err) => {
          this.verifying.set(false);
          this.verifyError.set(err?.error?.detail || 'Verification failed.');
        }
      });
  }

  printDocSummary(): void {
    window.print();
  }

  reopenPlanForEditing(): void {
    this.api.reopenEpisode(this.selectedEpisodeId()).subscribe({
      next: () => {
        this.flashToast('Plan unlocked for editing — review sections again when ready to re-verify');
        this.loadRoster();
        this.selectEpisode(this.selectedEpisodeId());
      }
    });
  }

  goToMobileView(): void {
    this.showProfileMenu.set(false);
    this.router.navigate(['/doctor-mobile']);
  }

  logout(): void {
    this.showProfileMenu.set(false);
    this.api.logout();
    this.router.navigate(['/login']);
  }

  private flashToast(msg: string): void {
    this.toastMessage.set(msg);
    setTimeout(() => this.toastMessage.set(''), 4000);
  }
}
