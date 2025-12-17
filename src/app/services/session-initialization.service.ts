import { Injectable } from '@angular/core';
import { UserSessionService } from './user-session.service';
import { FirebaseAuthService } from './firebase-auth.service';

@Injectable({
  providedIn: 'root'
})
export class SessionInitializationService {
  private initializationPromise: Promise<void> | null = null;

  constructor(
    private userSessionService: UserSessionService,
    private authService: FirebaseAuthService
  ) {}

  /**
   * Ensures user session is initialized before proceeding
   * This method can be called from any page to guarantee session is ready
   */
  async ensureSessionInitialized(): Promise<boolean> {
    // If already initializing, wait for that to complete
    if (this.initializationPromise) {
      await this.initializationPromise;
      return this.userSessionService.isAuthenticated;
    }

    // Check if session is already initialized
    if (this.userSessionService.isAuthenticated) {
      console.log('SessionInitializationService: Session already initialized');
      return true;
    }

    // Check Firebase auth state directly first
    const firebaseUser = this.authService.getCurrentUser();
    if (firebaseUser && this.userSessionService.isAuthenticated) {
      console.log('SessionInitializationService: Firebase user exists and session is authenticated');
      return true;
    }

    // Start initialization process
    this.initializationPromise = this.initializeSession();
    await this.initializationPromise;
    
    return this.userSessionService.isAuthenticated;
  }

  /**
   * Initialize session from Firebase auth state
   */
  private async initializeSession(): Promise<void> {
    try {
      console.log('SessionInitializationService: Starting session initialization...');
      
      // Wait for storage to be ready
      await this.userSessionService.waitForInitialization();
      
      // Check Firebase auth state
      const firebaseUser = this.authService.getCurrentUser();
      
      if (firebaseUser) {
        console.log('SessionInitializationService: Firebase user found, initializing session...');
        await this.userSessionService.initializeUserSession();
        console.log('SessionInitializationService: Session initialized successfully');
      } else {
        console.log('SessionInitializationService: No Firebase user found');
        await this.userSessionService.clearUserData();
      }
    } catch (error) {
      console.error('SessionInitializationService: Error during initialization:', error);
      await this.userSessionService.clearUserData();
    } finally {
      // Clear the promise so it can be called again if needed
      this.initializationPromise = null;
    }
  }

  /**
   * Force refresh the session (useful when auth state changes)
   */
  async refreshSession(): Promise<boolean> {
    console.log('SessionInitializationService: Refreshing session...');
    this.initializationPromise = null; // Clear any pending initialization
    return await this.ensureSessionInitialized();
  }

  /**
   * Get current user ID, ensuring session is initialized first
   */
  async getCurrentUserId(): Promise<string | null> {
    const isInitialized = await this.ensureSessionInitialized();
    return isInitialized ? this.userSessionService.currentUserId : null;
  }

  /**
   * Check if user is authenticated, ensuring session is initialized first
   */
  async isAuthenticated(): Promise<boolean> {
    return await this.ensureSessionInitialized();
  }
}
