import { Routes } from '@angular/router';
import { DoctorDashboardComponent } from './pages/doctor-dashboard.component';
import { DoctorMobileComponent } from './pages/doctor-mobile.component';
import { PatientCompanionComponent } from './pages/patient-companion.component';
import { LoginComponent } from './pages/login.component';
import { doctorOnlyGuard, patientOnlyGuard } from './guards/role.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  { path: 'login', component: LoginComponent },
  { path: 'doctor', component: DoctorDashboardComponent, canActivate: [doctorOnlyGuard] },
  { path: 'doctor-mobile', component: DoctorMobileComponent, canActivate: [doctorOnlyGuard] },
  { path: 'patient', component: PatientCompanionComponent, canActivate: [patientOnlyGuard] },
  { path: '**', redirectTo: 'login' }
];
