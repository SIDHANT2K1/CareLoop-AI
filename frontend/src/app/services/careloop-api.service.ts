import { Injectable, computed, signal } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../environments/environment';

export interface EpisodeSummary {
  id: string;
  patient_id: string;
  doctor_id: string;
  status: 'INTAKE_IN_PROGRESS' | 'PENDING_DOCTOR_REVIEW' | 'DOCTOR_VERIFIED' | 'ACTIVE_RECOVERY';
  is_urgent: boolean;
  urgent_reason: string | null;
  diet_rules: any;
  created_at: string;
  verified_at: string | null;
  patient_name: string;
  preferred_lang: string;
  age_sex: string;
  uhid: string;
  visit_slot: string;
  visit_reason: string;
  room_group: string;
  wait_minutes: number;
  intake_complete: boolean;
  chief_summary: string;
  assigned_doctor_name?: string;
  pending_patient_rx_review?: boolean;
  pending_intake_review?: boolean;
  doctor_notifications?: any[];
}

export interface AuthSessionUser {
  uid: string;
  role: 'DOCTOR' | 'PATIENT';
  full_name: string;
  email: string;
  clinic_name?: string;
  episode_id?: string;
  preferred_lang?: string;
}

const SESSION_STORAGE_KEY = 'careloop_auth_session_v1';

@Injectable({ providedIn: 'root' })
export class CareLoopApiService {
  readonly baseUrl = environment.apiBaseUrl;
  readonly currentUser = signal<AuthSessionUser | null>(null);
  readonly sessionToken = signal<string>('');
  readonly activePatientEpisodeId = signal<string>('ep-rohan-001');

  readonly isLoggedIn = computed(() => Boolean(this.currentUser() && this.sessionToken()));
  readonly activeRole = computed<'DOCTOR' | 'PATIENT' | null>(() => this.currentUser()?.role ?? null);

  constructor(private readonly http: HttpClient) {
    this.restoreSession();
  }

  private restoreSession(): void {
    try {
      const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed?.token && parsed?.user?.role) {
        this.sessionToken.set(parsed.token);
        this.currentUser.set(parsed.user);
        if (parsed.user.role === 'PATIENT' && parsed.user.episode_id) {
          this.activePatientEpisodeId.set(parsed.user.episode_id);
        }
      }
    } catch {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    }
  }

  listLoginProfiles(): Observable<{ doctors: any[]; patients: any[] }> {
    return this.http.get<{ doctors: any[]; patients: any[] }>(`${this.baseUrl}/api/v1/auth/profiles`);
  }

  private persistSession(res: { token: string; user: AuthSessionUser }): void {
    this.sessionToken.set(res.token);
    this.currentUser.set(res.user);
    if (res.user.role === 'PATIENT' && res.user.episode_id) {
      this.activePatientEpisodeId.set(res.user.episode_id);
    }
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(res));
  }

  login(role: 'DOCTOR' | 'PATIENT', profileId: string, email?: string): Observable<{ token: string; user: AuthSessionUser }> {
    return this.http
      .post<{ token: string; user: AuthSessionUser }>(
        `${this.baseUrl}/api/v1/auth/login`,
        {
          role,
          profile_id: profileId,
          email: email || null
        },
        { withCredentials: true }
      )
      .pipe(tap((res) => this.persistSession(res)));
  }

  registerWithPassword(payload: {
    role: 'DOCTOR' | 'PATIENT';
    identifier: string;
    password: string;
    full_name: string;
    specialty?: string;
    clinic_name?: string;
    preferred_lang?: string;
    age_sex?: string;
  }): Observable<{ token: string; user: AuthSessionUser }> {
    return this.http
      .post<{ token: string; user: AuthSessionUser }>(
        `${this.baseUrl}/api/v1/auth/register`,
        payload,
        { withCredentials: true }
      )
      .pipe(tap((res) => this.persistSession(res)));
  }

  loginWithPassword(
    role: 'DOCTOR' | 'PATIENT',
    identifier: string,
    password: string
  ): Observable<{ token: string; user: AuthSessionUser }> {
    return this.http
      .post<{ token: string; user: AuthSessionUser }>(
        `${this.baseUrl}/api/v1/auth/password-login`,
        { role, identifier, password },
        { withCredentials: true }
      )
      .pipe(tap((res) => this.persistSession(res)));
  }

  getGoogleSsoConfig(): Observable<{ enabled: boolean; client_id: string }> {
    return this.http.get<{ enabled: boolean; client_id: string }>(
      `${this.baseUrl}/api/v1/auth/google-config`
    );
  }

  setGoogleClientId(clientId: string): Observable<{ enabled: boolean; client_id: string }> {
    return this.http.post<{ enabled: boolean; client_id: string }>(
      `${this.baseUrl}/api/v1/auth/google-config`,
      { client_id: clientId }
    );
  }

  loginWithGoogle(
    role: 'DOCTOR' | 'PATIENT',
    credential: string,
    nonce: string,
    clientId?: string
  ): Observable<{ token: string; user: AuthSessionUser }> {
    return this.http
      .post<{ token: string; user: AuthSessionUser }>(
        `${this.baseUrl}/api/v1/auth/google`,
        { role, credential, nonce, client_id: clientId || null },
        { withCredentials: true }
      )
      .pipe(tap((res) => this.persistSession(res)));
  }

  logout(): void {
    // Disable Google Identity Services One Tap / FedCM auto-relogin per GIS sign-out protocol
    try {
      (window as any).google?.accounts?.id?.disableAutoSelect();
    } catch {}
    this.http.post(`${this.baseUrl}/api/v1/auth/logout`, {}, { withCredentials: true }).subscribe({
      error: () => {}
    });
    this.sessionToken.set('');
    this.currentUser.set(null);
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
  }

  private buildHeaders(): HttpHeaders {
    let headers = new HttpHeaders();
    const token = this.sessionToken();
    const user = this.currentUser();
    if (token) {
      headers = headers.set('Authorization', `Bearer ${token}`);
    } else if (user) {
      headers = headers.set('X-Demo-Role', user.role).set('X-Demo-User-Id', user.uid);
    }
    return headers;
  }

  getSystemStatus(): Observable<any> {
    return this.http.get(`${this.baseUrl}/api/v1/system/status`);
  }

  listDoctorEpisodes(sortBy = 'triage_urgency', timeFilter = 'all'): Observable<{
    unified_roster: boolean;
    count: number;
    episodes: EpisodeSummary[];
  }> {
    const params = new HttpParams().set('sort_by', sortBy).set('time_filter', timeFilter);
    return this.http.get<any>(`${this.baseUrl}/api/v1/doctor/episodes`, {
      headers: this.buildHeaders(),
      params
    });
  }

  getDoctorEpisodeDetail(episodeId: string): Observable<any> {
    return this.http.get(`${this.baseUrl}/api/v1/doctor/episodes/${episodeId}`, {
      headers: this.buildHeaders()
    });
  }

  updateDraftSoap(episodeId: string, payload: any): Observable<any> {
    return this.http.patch(`${this.baseUrl}/api/v1/doctor/episodes/${episodeId}/soap`, payload, {
      headers: this.buildHeaders()
    });
  }

  submitIntake(formData: FormData): Observable<any> {
    return this.http.post(`${this.baseUrl}/api/v1/intake`, formData, {
      headers: this.buildHeaders()
    });
  }

  uploadPrescription(
    episodeId: string,
    role: 'PATIENT' | 'DOCTOR',
    file: File,
    notesHint = ''
  ): Observable<any> {
    const fd = new FormData();
    fd.append('episode_id', episodeId);
    fd.append('uploaded_by_role', role);
    fd.append('notes_hint', notesHint);
    fd.append('file', file);
    return this.http.post(`${this.baseUrl}/api/v1/prescriptions/upload`, fd, {
      headers: this.buildHeaders()
    });
  }

  verifyEpisode(episodeId: string, payload: any): Observable<any> {
    return this.http.post(`${this.baseUrl}/api/v1/episodes/${episodeId}/verify`, payload, {
      headers: this.buildHeaders()
    });
  }

  getPatientRecoveryPortal(episodeId: string): Observable<any> {
    return this.http.get(`${this.baseUrl}/api/v1/patient/episodes/${episodeId}/recovery`, {
      headers: this.buildHeaders()
    });
  }

  checkMedicationDose(
    episodeId: string,
    medicineName: string,
    slot: 'MORNING' | 'AFTERNOON' | 'NIGHT',
    taken: boolean
  ): Observable<any> {
    return this.http.post(
      `${this.baseUrl}/api/v1/patient/episodes/${episodeId}/medications/check`,
      { medicine_name: medicineName, slot, taken },
      { headers: this.buildHeaders() }
    );
  }

  logMedicationEodSummary(episodeId: string): Observable<any> {
    return this.http.post(
      `${this.baseUrl}/api/v1/patient/episodes/${episodeId}/medications/log-eod`,
      {},
      { headers: this.buildHeaders() }
    );
  }

  submitRecoveryLog(
    episodeId: string,
    logType: 'MEAL_CHECK' | 'SYMPTOM' | 'WOUND',
    notes: string,
    photo?: File | null
  ): Observable<any> {
    const fd = new FormData();
    fd.append('episode_id', episodeId);
    fd.append('log_type', logType);
    fd.append('notes', notes);
    if (photo) {
      fd.append('photo', photo);
    }
    return this.http.post(`${this.baseUrl}/api/v1/recovery-logs`, fd, {
      headers: this.buildHeaders()
    });
  }

  listDoctors(): Observable<{ count: number; doctors: any[] }> {
    return this.http.get<{ count: number; doctors: any[] }>(`${this.baseUrl}/api/v1/doctors`);
  }

  getPatientTimeline(): Observable<any> {
    return this.http.get(`${this.baseUrl}/api/v1/patient/timeline`, {
      headers: this.buildHeaders()
    });
  }

  submitPatientCheckIn(
    doctorId: string,
    checkInType: 'CLINIC_CHECKIN' | 'PLAN_REVIEW',
    notes: string
  ): Observable<any> {
    return this.http.post(
      `${this.baseUrl}/api/v1/patient/check-in`,
      { doctor_id: doctorId, check_in_type: checkInType, notes },
      { headers: this.buildHeaders() }
    );
  }

  getDoctorNotifications(): Observable<{ count: number; notifications: any[] }> {
    return this.http.get<{ count: number; notifications: any[] }>(
      `${this.baseUrl}/api/v1/doctor/notifications`,
      { headers: this.buildHeaders() }
    );
  }

  reopenEpisode(episodeId: string): Observable<any> {
    return this.http.post(
      `${this.baseUrl}/api/v1/doctor/episodes/${episodeId}/reopen`,
      {},
      { headers: this.buildHeaders() }
    );
  }

  autoSyncPatientCalendar(
    episodeId: string,
    patientEmail?: string,
    patientAccessToken?: string
  ): Observable<any> {
    return this.http.post(
      `${this.baseUrl}/api/v1/patient/episodes/${episodeId}/calendar/auto-sync`,
      {
        patient_email: patientEmail || null,
        patient_access_token: patientAccessToken || null
      },
      { headers: this.buildHeaders() }
    );
  }

  setGeminiApiKey(apiKey: string): Observable<any> {
    return this.http.post(
      `${this.baseUrl}/api/v1/system/gemini-key`,
      { api_key: apiKey },
      { headers: this.buildHeaders() }
    );
  }

  updateWorkspaceOAuthToken(accessToken: string, clientId?: string): Observable<any> {
    return this.http.post(
      `${this.baseUrl}/api/v1/workspace/oauth/token`,
      { access_token: accessToken, client_id: clientId || null },
      { headers: this.buildHeaders() }
    );
  }
}
