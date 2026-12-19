import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { CareLoopApiService } from '../services/careloop-api.service';

export const doctorOnlyGuard: CanActivateFn = () => {
  const api = inject(CareLoopApiService);
  const router = inject(Router);
  if (!api.isLoggedIn()) {
    return router.createUrlTree(['/login']);
  }
  if (api.activeRole() !== 'DOCTOR') {
    return router.createUrlTree(['/patient']);
  }
  return true;
};

export const patientOnlyGuard: CanActivateFn = () => {
  const api = inject(CareLoopApiService);
  const router = inject(Router);
  if (!api.isLoggedIn()) {
    return router.createUrlTree(['/login']);
  }
  if (api.activeRole() !== 'PATIENT') {
    return router.createUrlTree(['/doctor']);
  }
  return true;
};
