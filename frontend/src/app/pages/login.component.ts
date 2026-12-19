import {
  Component,
  ElementRef,
  NgZone,
  OnInit,
  ViewChild,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { CareLoopApiService } from '../services/careloop-api.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="min-h-screen bg-light-background flex items-center justify-center p-gutter-lg">
      <div class="w-full max-w-md rounded-md bg-white border border-light-outline-variant p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">

        <!-- Brand Header -->
        <div class="flex items-center gap-gutter-md">
          <div class="w-10 h-10 rounded bg-brand-teal-tint text-brand-teal border border-light-primary-container flex items-center justify-center shrink-0">
            <span class="material-symbols-outlined text-headline-md">all_inclusive</span>
          </div>
          <div class="flex flex-col">
            <div class="flex items-center gap-gutter-xs">
              <h1 class="font-headline text-headline-md text-light-on-surface">CareLoop AI</h1>
              <span class="px-gutter-sm py-0.5 rounded-full bg-brand-teal-tint text-on-brand-teal-tint font-label text-label-sm">
                Secure Portal
              </span>
            </div>
            <p class="font-body text-body-sm text-light-on-surface-variant">
              Role-isolated authentication for Doctors &amp; Patients
            </p>
          </div>
        </div>

        <!-- 1. Strict Role Selector Tabs -->
        <div class="grid grid-cols-2 gap-gutter-xs p-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant">
          <button
            type="button"
            (click)="selectTab('DOCTOR')"
            [class]="loginTab() === 'DOCTOR'
              ? 'py-gutter-sm px-gutter-md rounded-sm bg-light-primary text-white font-label text-label-md cursor-pointer'
              : 'py-gutter-sm px-gutter-md rounded-sm text-light-on-surface-variant font-label text-label-md cursor-pointer'"
          >
            Doctor Login
          </button>
          <button
            type="button"
            (click)="selectTab('PATIENT')"
            [class]="loginTab() === 'PATIENT'
              ? 'py-gutter-sm px-gutter-md rounded-sm bg-light-primary text-white font-label text-label-md cursor-pointer'
              : 'py-gutter-sm px-gutter-md rounded-sm text-light-on-surface-variant font-label text-label-md cursor-pointer'"
          >
            Patient Login
          </button>
        </div>

        <!-- 2. Sign In vs Create Account Mode Switcher -->
        <div class="flex items-center justify-between border-b border-light-outline-variant pb-2">
          <span class="font-headline text-title-sm text-light-on-surface">
            {{ authMode() === 'SIGN_IN' ? 'Sign In with Credentials' : 'Create New ' + (loginTab() === 'DOCTOR' ? 'Doctor' : 'Patient') + ' Account' }}
          </span>
          <button
            type="button"
            (click)="toggleAuthMode()"
            class="font-label text-xs text-brand-teal underline cursor-pointer"
          >
            {{ authMode() === 'SIGN_IN' ? 'New user? Create account' : 'Already have an account? Sign in' }}
          </button>
        </div>

        <!-- 3. Username / Email & Password Form -->
        <form (ngSubmit)="submitCredentials()" class="flex flex-col gap-3">
          <!-- Extra Sign-Up Fields -->
          <ng-container *ngIf="authMode() === 'REGISTER'">
            <label class="flex flex-col gap-1">
              <span class="font-label text-xs text-light-on-surface">Full Name</span>
              <input
                type="text"
                name="fullName"
                [(ngModel)]="fullName"
                [placeholder]="loginTab() === 'DOCTOR' ? 'Dr. Rahul Mehta, MD' : 'Aarav Kulkarni'"
                required
                class="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 font-body text-sm text-light-on-surface focus:bg-white focus:border-brand-teal"
              />
            </label>

            <div *ngIf="loginTab() === 'DOCTOR'" class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label class="flex flex-col gap-1">
                <span class="font-label text-xs text-light-on-surface">Specialty</span>
                <input
                  type="text"
                  name="specialty"
                  [(ngModel)]="specialty"
                  placeholder="Internal Medicine"
                  class="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 font-body text-xs"
                />
              </label>
              <label class="flex flex-col gap-1">
                <span class="font-label text-xs text-light-on-surface">Clinic Name</span>
                <input
                  type="text"
                  name="clinicName"
                  [(ngModel)]="clinicName"
                  placeholder="CareLoop OPD"
                  class="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 font-body text-xs"
                />
              </label>
            </div>

            <div *ngIf="loginTab() === 'PATIENT'" class="grid grid-cols-2 gap-2">
              <label class="flex flex-col gap-1">
                <span class="font-label text-xs text-light-on-surface">Age / Sex</span>
                <input
                  type="text"
                  name="ageSex"
                  [(ngModel)]="ageSex"
                  placeholder="42M"
                  class="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 font-mono text-xs"
                />
              </label>
              <label class="flex flex-col gap-1">
                <span class="font-label text-xs text-light-on-surface">Preferred Language</span>
                <select
                  name="preferredLang"
                  [(ngModel)]="preferredLang"
                  class="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 font-body text-xs"
                >
                  <option value="hi">Hindi (हिन्दी)</option>
                  <option value="en">English</option>
                  <option value="mr">Marathi (मराठी)</option>
                  <option value="ta">Tamil (தமிழ்)</option>
                  <option value="kn">Kannada (ಕನ್ನಡ)</option>
                </select>
              </label>
            </div>
          </ng-container>

          <label class="flex flex-col gap-1">
            <span class="font-label text-xs text-light-on-surface">Username or Email</span>
            <input
              type="text"
              name="identifier"
              [(ngModel)]="identifier"
              autocomplete="username"
              [placeholder]="loginTab() === 'DOCTOR' ? 'dr.sharma@careloop.clinic' : 'patient@example.com'"
              required
              class="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 font-body text-sm text-light-on-surface focus:bg-white focus:border-brand-teal"
            />
          </label>

          <label class="flex flex-col gap-1">
            <span class="font-label text-xs text-light-on-surface">
              Password {{ authMode() === 'REGISTER' ? '(min 8 characters)' : '' }}
            </span>
            <div class="relative flex items-center">
              <input
                [type]="showPassword() ? 'text' : 'password'"
                name="password"
                [(ngModel)]="password"
                [autocomplete]="authMode() === 'REGISTER' ? 'new-password' : 'current-password'"
                placeholder="••••••••"
                required
                class="w-full rounded border border-light-outline-variant bg-light-surface-container-low pl-3 pr-10 py-2 font-body text-sm text-light-on-surface focus:bg-white focus:border-brand-teal"
              />
              <button
                type="button"
                (click)="showPassword.set(!showPassword())"
                class="absolute right-2.5 text-light-outline hover:text-light-on-surface cursor-pointer"
              >
                <span class="material-symbols-outlined text-title-sm">{{ showPassword() ? 'visibility_off' : 'visibility' }}</span>
              </button>
            </div>
          </label>

          <label *ngIf="loginTab() === 'DOCTOR'" class="flex flex-col gap-1">
            <span class="font-label text-xs text-light-on-surface">Preferred Workspace Layout</span>
            <select
              name="doctorViewPref"
              [(ngModel)]="doctorViewPref"
              class="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 font-body text-xs text-light-on-surface"
            >
              <option value="desktop">Desktop Consultation Dashboard (3-Pane)</option>
              <option value="mobile">Doctor Mobile App (Queue • Consult • Rx)</option>
            </select>
          </label>

          <button
            type="submit"
            [disabled]="loading()"
            class="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded bg-light-primary text-white font-label text-label-lg hover:bg-on-brand-teal-tint cursor-pointer"
          >
            <span class="material-symbols-outlined text-title-sm">{{ authMode() === 'SIGN_IN' ? 'login' : 'person_add' }}</span>
            <span>
              {{ loading() ? 'Authenticating...' : (authMode() === 'SIGN_IN' ? 'Sign In as ' + (loginTab() === 'DOCTOR' ? 'Doctor' : 'Patient') : 'Create ' + (loginTab() === 'DOCTOR' ? 'Doctor' : 'Patient') + ' Account') }}
            </span>
          </button>
        </form>

        <!-- 4. Divider + Continue with Google SSO (Google Identity Services BFF) -->
        <div class="relative flex items-center py-0.5">
          <div class="flex-grow border-t border-light-outline-variant"></div>
          <span class="shrink mx-3 font-mono text-[11px] text-light-outline uppercase">or</span>
          <div class="flex-grow border-t border-light-outline-variant"></div>
        </div>

        <div class="flex flex-col gap-2">
          <!-- Official GIS Rendered Button Container when GOOGLE_OAUTH_CLIENT_ID is active -->
          <div
            #gisButtonContainer
            [class.hidden]="!googleSsoReady()"
            class="w-full flex justify-center min-h-[42px]"
          ></div>

          <!-- Clean Continue with Google Button when Client ID isn't entered yet -->
          <button
            *ngIf="!googleSsoReady()"
            type="button"
            (click)="showGoogleSetup.set(!showGoogleSetup())"
            class="w-full inline-flex items-center justify-center gap-2.5 py-2.5 px-4 rounded border border-light-outline-variant bg-white hover:bg-light-surface-container-low text-light-on-surface font-label text-sm shadow-2xs cursor-pointer"
          >
            <svg class="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/>
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/>
              <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.13-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/>
              <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/>
            </svg>
            <span>Continue with Google ({{ loginTab() === 'DOCTOR' ? 'Doctor' : 'Patient' }} SSO)</span>
          </button>

          <!-- Inline OAuth Client ID Setup Helper (Zero Hardcoded IDs in Source!) -->
          <div
            *ngIf="showGoogleSetup() && !googleSsoReady()"
            class="rounded border border-light-primary-container bg-brand-teal-tint/50 p-3 flex flex-col gap-2 text-xs"
          >
            <span class="font-headline text-on-brand-teal-tint">Connect Google OAuth 2.0 Web Client ID</span>
            <p class="text-light-on-surface-variant">
              Paste your GCP project's Web Client ID (<code>...apps.googleusercontent.com</code>) or set <code>GOOGLE_OAUTH_CLIENT_ID</code> in <code>.env</code> / Secret Manager to activate live Google SSO:
            </p>
            <div class="flex gap-1.5">
              <input
                type="text"
                [(ngModel)]="pendingGoogleClientId"
                placeholder="123456-abc.apps.googleusercontent.com"
                class="flex-1 px-2.5 py-1.5 rounded border border-light-outline-variant bg-white font-mono text-xs"
              />
              <button
                type="button"
                (click)="activateGoogleClientId()"
                class="px-3 py-1.5 rounded bg-light-primary text-white font-label text-xs cursor-pointer"
              >
                Enable SSO
              </button>
            </div>
          </div>
        </div>

        <p *ngIf="errorMsg()" class="rounded bg-red-flag-container border border-red-flag/30 p-2.5 text-xs text-on-red-flag-container font-label">
          {{ errorMsg() }}
        </p>

        <!-- 5. Collapsible Quick Demo Profiles (For Local Walkthrough / Sprint Evaluation) -->
        <div class="pt-2 border-t border-light-outline-variant flex flex-col gap-2">
          <button
            type="button"
            (click)="showDemoProfiles.set(!showDemoProfiles())"
            class="flex items-center justify-between text-xs text-light-on-surface-variant hover:text-light-on-surface font-label cursor-pointer"
          >
            <span>Quick Demo Profiles (Walkthrough Mode)</span>
            <span class="material-symbols-outlined text-sm">{{ showDemoProfiles() ? 'expand_less' : 'expand_more' }}</span>
          </button>

          <div *ngIf="showDemoProfiles()" class="rounded bg-light-surface-container-low border border-light-outline-variant p-3 flex flex-col gap-2">
            <ng-container *ngIf="loginTab() === 'DOCTOR'">
              <select
                [(ngModel)]="selectedDoctorId"
                class="w-full rounded border border-light-outline-variant bg-white px-2.5 py-1.5 font-body text-xs"
              >
                <option *ngFor="let d of doctors()" [value]="d.profile_id">
                  {{ d.full_name }} — {{ d.subtitle }}
                </option>
              </select>
              <button
                type="button"
                (click)="signInDemoDoctor()"
                class="w-full py-1.5 px-3 rounded bg-brand-teal-tint text-on-brand-teal-tint border border-brand-teal font-label text-xs cursor-pointer"
              >
                Quick Sign-In to Selected Doctor Profile
              </button>
            </ng-container>

            <ng-container *ngIf="loginTab() === 'PATIENT'">
              <select
                [(ngModel)]="selectedPatientId"
                class="w-full rounded border border-light-outline-variant bg-white px-2.5 py-1.5 font-body text-xs"
              >
                <option *ngFor="let p of patients()" [value]="p.profile_id">
                  {{ p.full_name }} — {{ p.subtitle }}
                </option>
              </select>
              <button
                type="button"
                (click)="signInDemoPatient()"
                class="w-full py-1.5 px-3 rounded bg-brand-teal-tint text-on-brand-teal-tint border border-brand-teal font-label text-xs cursor-pointer"
              >
                Quick Sign-In to Selected Patient Profile
              </button>
            </ng-container>
          </div>
        </div>
      </div>
    </div>
  `
})
export class LoginComponent implements OnInit {
  @ViewChild('gisButtonContainer') gisButtonContainer?: ElementRef<HTMLDivElement>;

  private readonly api = inject(CareLoopApiService);
  private readonly router = inject(Router);
  private readonly zone = inject(NgZone);

  readonly loginTab = signal<'DOCTOR' | 'PATIENT'>('DOCTOR');
  readonly authMode = signal<'SIGN_IN' | 'REGISTER'>('SIGN_IN');
  readonly showPassword = signal(false);
  readonly showDemoProfiles = signal(false);
  readonly showGoogleSetup = signal(false);
  readonly googleSsoReady = signal(false);

  readonly doctors = signal<any[]>([]);
  readonly patients = signal<any[]>([]);
  readonly loading = signal(false);
  readonly errorMsg = signal('');

  identifier = '';
  password = '';
  fullName = '';
  specialty = 'Internal Medicine & Diabetology';
  clinicName = 'CareLoop Multispecialty OPD';
  ageSex = '38M';
  preferredLang = 'hi';

  selectedDoctorId = 'doc-ananya-001';
  doctorViewPref: 'desktop' | 'mobile' = 'desktop';
  selectedPatientId = 'pat-rohan-001';

  pendingGoogleClientId = '';
  private activeGoogleClientId = '';
  private currentNonce = '';

  ngOnInit(): void {
    if (this.api.isLoggedIn()) {
      this.router.navigate([this.api.activeRole() === 'DOCTOR' ? '/doctor' : '/patient']);
      return;
    }
    this.api.listLoginProfiles().subscribe({
      next: (res) => {
        this.doctors.set(res.doctors || []);
        this.patients.set(res.patients || []);
        if (res.doctors?.length) this.selectedDoctorId = res.doctors[0].profile_id;
        if (res.patients?.length) this.selectedPatientId = res.patients[0].profile_id;
      }
    });
    this.api.getGoogleSsoConfig().subscribe({
      next: (cfg) => {
        if (cfg.enabled && cfg.client_id) {
          this.activeGoogleClientId = cfg.client_id;
          this.loadAndMountGoogleIdentity();
        }
      }
    });
  }

  selectTab(tab: 'DOCTOR' | 'PATIENT'): void {
    this.loginTab.set(tab);
    this.errorMsg.set('');
    if (this.activeGoogleClientId) {
      this.renderGoogleButton();
    }
  }

  toggleAuthMode(): void {
    this.authMode.set(this.authMode() === 'SIGN_IN' ? 'REGISTER' : 'SIGN_IN');
    this.errorMsg.set('');
  }

  submitCredentials(): void {
    const id = this.identifier.trim();
    if (!id || !this.password) {
      this.errorMsg.set('Please enter your username/email and password.');
      return;
    }
    if (this.authMode() === 'REGISTER') {
      if (this.password.length < 8) {
        this.errorMsg.set('Password must be at least 8 characters long.');
        return;
      }
      if (!this.fullName.trim()) {
        this.errorMsg.set('Please enter your full name.');
        return;
      }
      this.loading.set(true);
      this.errorMsg.set('');
      this.api
        .registerWithPassword({
          role: this.loginTab(),
          identifier: id,
          password: this.password,
          full_name: this.fullName.trim(),
          specialty: this.specialty,
          clinic_name: this.clinicName,
          preferred_lang: this.preferredLang,
          age_sex: this.ageSex
        })
        .subscribe({
          next: () => this.completeNavigation(),
          error: (err) => {
            this.loading.set(false);
            this.errorMsg.set(err?.error?.detail || 'Account registration failed.');
          }
        });
      return;
    }

    this.loading.set(true);
    this.errorMsg.set('');
    this.api.loginWithPassword(this.loginTab(), id, this.password).subscribe({
      next: () => this.completeNavigation(),
      error: (err) => {
        this.loading.set(false);
        this.errorMsg.set(err?.error?.detail || 'Invalid username/email or password.');
      }
    });
  }

  activateGoogleClientId(): void {
    const cid = this.pendingGoogleClientId.trim();
    if (!cid) return;
    this.api.setGoogleClientId(cid).subscribe({
      next: (res) => {
        this.activeGoogleClientId = res.client_id;
        this.showGoogleSetup.set(false);
        this.loadAndMountGoogleIdentity();
      },
      error: () => this.errorMsg.set('Please enter a valid Google OAuth 2.0 Web Client ID.')
    });
  }

  /**
   * Deterministic dynamic script loader for Google Identity Services (https://accounts.google.com/gsi/client)
   * per official Sign In With Google SPA lifecycle rules (no gapi.auth2, no setInterval polling).
   */
  private loadAndMountGoogleIdentity(): void {
    const win = window as any;
    if (win.google?.accounts?.id) {
      this.renderGoogleButton();
      return;
    }
    const src = 'https://accounts.google.com/gsi/client';
    const existing = document.querySelector(`script[src="${src}"]`) as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => this.zone.run(() => this.renderGoogleButton()));
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.defer = true;
    script.onload = () => this.zone.run(() => this.renderGoogleButton());
    script.onerror = () =>
      this.zone.run(() => this.errorMsg.set('Unable to load Google Identity Services SDK.'));
    document.head.appendChild(script);
  }

  private generateCryptoNonce(): string {
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  private renderGoogleButton(): void {
    const win = window as any;
    if (!win.google?.accounts?.id || !this.activeGoogleClientId) return;
    this.currentNonce = this.generateCryptoNonce();

    win.google.accounts.id.initialize({
      client_id: this.activeGoogleClientId,
      nonce: this.currentNonce,
      callback: (response: { credential?: string }) => {
        this.zone.run(() => {
          if (!response?.credential) {
            this.errorMsg.set('Google sign-in was cancelled or returned no credential.');
            return;
          }
          this.loading.set(true);
          this.errorMsg.set('');
          this.api
            .loginWithGoogle(
              this.loginTab(),
              response.credential,
              this.currentNonce,
              this.activeGoogleClientId
            )
            .subscribe({
              next: () => this.completeNavigation(),
              error: (err) => {
                this.loading.set(false);
                this.errorMsg.set(err?.error?.detail || 'Google SSO verification failed.');
              }
            });
        });
      }
    });

    this.googleSsoReady.set(true);
    setTimeout(() => {
      const el = this.gisButtonContainer?.nativeElement;
      if (el) {
        el.innerHTML = '';
        win.google.accounts.id.renderButton(el, {
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          width: 360
        });
      }
    }, 0);
  }

  signInDemoDoctor(): void {
    this.loading.set(true);
    this.errorMsg.set('');
    const doc = this.doctors().find((d) => d.profile_id === this.selectedDoctorId);
    this.api.login('DOCTOR', this.selectedDoctorId, doc?.email).subscribe({
      next: () => this.completeNavigation(),
      error: (err) => {
        this.loading.set(false);
        this.errorMsg.set(err?.error?.detail || 'Doctor login failed.');
      }
    });
  }

  signInDemoPatient(): void {
    this.loading.set(true);
    this.errorMsg.set('');
    const pat = this.patients().find((p) => p.profile_id === this.selectedPatientId);
    this.api.login('PATIENT', this.selectedPatientId, pat?.email).subscribe({
      next: () => this.completeNavigation(),
      error: (err) => {
        this.loading.set(false);
        this.errorMsg.set(err?.error?.detail || 'Patient login failed.');
      }
    });
  }

  private completeNavigation(): void {
    this.loading.set(false);
    if (this.loginTab() === 'DOCTOR') {
      this.router.navigate([this.doctorViewPref === 'mobile' ? '/doctor-mobile' : '/doctor']);
    } else {
      this.router.navigate(['/patient']);
    }
  }
}
