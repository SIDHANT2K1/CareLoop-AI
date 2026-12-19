import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { CareLoopApiService } from './services/careloop-api.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <!-- Slim Role-Appropriate Top Bar (Only shown when logged in; respects strict Doctor vs Patient isolation) -->
    <div *ngIf="api.isLoggedIn()" class="bg-[#0B1C30] text-white px-gutter-lg py-1.5 text-xs border-b border-slate-700">
      <div class="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="px-2 py-0.5 rounded bg-[#0D9488] text-white font-label font-semibold">
            {{ api.activeRole() === 'DOCTOR' ? 'Doctor Session' : 'Patient Session' }}:
            {{ api.currentUser()?.full_name }}
          </span>

          <!-- Doctor can toggle only between Doctor Desktop and Doctor Mobile layouts -->
          <nav *ngIf="api.activeRole() === 'DOCTOR'" class="inline-flex rounded bg-slate-800 p-0.5 gap-0.5">
            <a
              routerLink="/doctor"
              routerLinkActive="bg-[#0D9488] text-white"
              class="px-2.5 py-0.5 rounded text-slate-200 hover:text-white font-label"
            >
              Desktop 3-Pane
            </a>
            <a
              routerLink="/doctor-mobile"
              routerLinkActive="bg-[#0D9488] text-white"
              class="px-2.5 py-0.5 rounded text-slate-200 hover:text-white font-label"
            >
              Mobile OPD
            </a>
          </nav>
        </div>

        <div class="flex items-center gap-2">
          <span class="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 text-teal-300 font-mono">
            AI: {{ sysStatus()?.gemini_model || 'gemini-4-hydrogen' }}
          </span>
          <button
            *ngIf="api.activeRole() === 'DOCTOR'"
            type="button"
            (click)="showOauthModal.set(true)"
            class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 cursor-pointer"
          >
            <span class="material-symbols-outlined text-sm">sync_lock</span>
            <span>Workspace: {{ sysStatus()?.workspace?.mode === 'live_google_workspace' ? 'Live' : 'Mock' }}</span>
          </button>
        </div>
      </div>
    </div>

    <router-outlet></router-outlet>

    <!-- Google Workspace OAuth Configuration Modal (Doctor Only) -->
    <div
      *ngIf="showOauthModal()"
      class="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
    >
      <div class="w-full max-w-lg rounded-md bg-white border border-light-outline-variant p-6 shadow-xl flex flex-col gap-4">
        <div class="flex items-center justify-between border-b border-light-outline-variant pb-3">
          <div>
            <h2 class="font-headline text-headline-md text-light-on-surface">Google Workspace OAuth 2.0</h2>
            <p class="text-body-sm text-light-on-surface-variant">
              Connect Docs, Calendar &amp; Gmail APIs (or keep fallback mode).
            </p>
          </div>
          <button
            type="button"
            (click)="showOauthModal.set(false)"
            class="w-8 h-8 rounded bg-light-surface-container-low flex items-center justify-center cursor-pointer"
          >
            <span class="material-symbols-outlined text-base">close</span>
          </button>
        </div>

        <label class="flex flex-col gap-1">
          <span class="font-label text-label-md text-light-on-surface">OAuth 2.0 Client ID (Optional)</span>
          <input
            type="text"
            [(ngModel)]="oauthClientId"
            placeholder="xxxx.apps.googleusercontent.com"
            class="rounded border border-light-outline-variant px-3 py-2 text-body-sm"
          />
        </label>

        <label class="flex flex-col gap-1">
          <span class="font-label text-label-md text-light-on-surface">OAuth 2.0 Access Token</span>
          <input
            type="password"
            [(ngModel)]="oauthAccessToken"
            placeholder="ya29.a0..."
            class="rounded border border-light-outline-variant px-3 py-2 text-body-sm"
          />
        </label>

        <div class="flex items-center justify-end gap-2 pt-2 border-t border-light-outline-variant">
          <button
            type="button"
            (click)="showOauthModal.set(false)"
            class="px-4 py-2 rounded border border-light-outline-variant text-label-md cursor-pointer"
          >
            Keep Fallback Mode
          </button>
          <button
            type="button"
            (click)="saveOauth()"
            class="px-4 py-2 rounded bg-light-primary text-white font-label text-label-md cursor-pointer"
          >
            Save Runtime OAuth Token
          </button>
        </div>
      </div>
    </div>
  `
})
export class AppComponent implements OnInit {
  readonly api = inject(CareLoopApiService);
  private readonly router = inject(Router);

  readonly sysStatus = signal<any>(null);
  readonly showOauthModal = signal(false);

  oauthClientId = '';
  oauthAccessToken = '';

  ngOnInit(): void {
    this.refreshMeta();
  }

  refreshMeta(): void {
    this.api.getSystemStatus().subscribe({
      next: (res) => this.sysStatus.set(res),
      error: () => {}
    });
  }

  saveOauth(): void {
    if (!this.oauthAccessToken.trim()) {
      this.showOauthModal.set(false);
      return;
    }
    this.api.updateWorkspaceOAuthToken(this.oauthAccessToken, this.oauthClientId).subscribe({
      next: () => {
        this.oauthAccessToken = '';
        this.showOauthModal.set(false);
        this.refreshMeta();
      }
    });
  }
}
