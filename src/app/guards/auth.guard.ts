import { Injectable } from '@angular/core';
import { CanActivate, Router, ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { Observable, of } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { FirebaseAuthService } from '../services/firebase-auth.service';
import { SessionInitializationService } from '../services/session-initialization.service';

@Injectable({
  providedIn: 'root'
})
export class AuthGuard implements CanActivate {
  
  constructor(
    private authService: FirebaseAuthService,
    private sessionInitService: SessionInitializationService,
    private router: Router
  ) {}

  canActivate(
    route: ActivatedRouteSnapshot,
    state: RouterStateSnapshot
  ): Observable<boolean> | Promise<boolean> | boolean {
    
    // Check Firebase auth state directly first
    const firebaseUser = this.authService.getCurrentUser();
    
    if (!firebaseUser) {
      console.log('AuthGuard: No Firebase user found, redirecting to login');
      this.router.navigate(['/login']);
      return false;
    }
    
    // Ensure session is initialized
    return this.sessionInitService.ensureSessionInitialized().then(isAuthenticated => {
      if (!isAuthenticated) {
        console.log('AuthGuard: Session not authenticated, redirecting to login');
        this.router.navigate(['/login']);
        return false;
      }
      
      console.log('AuthGuard: User is authenticated, allowing access');
      return true;
    }).catch(error => {
      console.error('AuthGuard: Error checking authentication:', error);
      this.router.navigate(['/login']);
      return false;
    });
  }
}
