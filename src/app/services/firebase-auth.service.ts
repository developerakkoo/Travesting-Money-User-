import { Injectable } from '@angular/core';
import { 
  Auth, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged,
  User,
  sendPasswordResetEmail,
  updateProfile
} from '@angular/fire/auth';
import { Observable, from, firstValueFrom } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import { UserManagementService, UserRegistrationData } from './user-management.service';

@Injectable({
  providedIn: 'root'
})
export class FirebaseAuthService {
  currentUser$: Observable<User | null>;

  constructor(
    private auth: Auth,
    private userManagementService: UserManagementService
  ) {
    this.currentUser$ = new Observable(observer => {
      return onAuthStateChanged(this.auth, (user) => {
        observer.next(user);
      });
    });
  }

  // Sign in with email and password
  async signIn(email: string, password: string): Promise<any> {
    try {
      const result = await signInWithEmailAndPassword(this.auth, email, password);
      
      // Update last login time in Firestore
      if (result.user) {
        await this.userManagementService.updateLastLogin(result.user.uid);
      }
      
      return result;
    } catch (error) {
      console.error('Sign in error:', error);
      throw error;
    }
  }

  // Create new user with email and password and save to Firestore
  async signUp(userData: UserRegistrationData): Promise<any> {
    try {
      console.log('=== FIREBASE SIGN UP DEBUG ===');
      console.log('Email being passed:', userData.email);
      console.log('Email type:', typeof userData.email);
      console.log('Email length:', userData.email?.length || 0);
      console.log('Email trimmed:', userData.email?.trim());
      console.log('================================');
      
      // First, create the user in Firebase Auth
      const result = await createUserWithEmailAndPassword(this.auth, userData.email, userData.password);
      
      if (result.user) {
        // Then, create the user profile in Firestore
        await this.userManagementService.createUserProfile(result.user.uid, userData);
        
        // Update the display name in Firebase Auth
        await updateProfile(result.user, { displayName: userData.name });
        
        console.log('User registration completed successfully:', result.user.uid);
      }
      
      return result;
    } catch (error) {
      console.error('Sign up error:', error);
      throw error;
    }
  }

  // Sign out
  signOut(): Promise<void> {
    return signOut(this.auth);
  }

  // Get current user
  getCurrentUser(): User | null {
    return this.auth.currentUser;
  }

  // Get current user ID
  getCurrentUserId(): string | null {
    return this.auth.currentUser?.uid || null;
  }

  // Check if user is authenticated
  isAuthenticated(): Observable<boolean> {
    return this.currentUser$.pipe(
      map(user => !!user)
    );
  }

  // Send password reset email
  resetPassword(email: string): Promise<void> {
    return sendPasswordResetEmail(this.auth, email);
  }

  // Listen to auth state changes
  onAuthStateChanged(callback: (user: User | null) => void): () => void {
    return onAuthStateChanged(this.auth, callback);
  }

  // Update user profile
  updateUserProfile(displayName: string, photoURL?: string): Promise<void> {
    const user = this.auth.currentUser;
    if (user) {
      return updateProfile(user, { displayName, photoURL });
    }
    return Promise.reject('No user logged in');
  }

  // Check if user exists by email
  async checkUserExists(email: string): Promise<boolean> {
    try {
      const user = await firstValueFrom(this.userManagementService.getUserByEmail(email));
      return !!user;
    } catch (error) {
      console.error('Error checking if user exists:', error);
      return false;
    }
  }

  // Check if phone number is already registered
  async checkPhoneExists(phoneNumber: string): Promise<boolean> {
    try {
      const user = await firstValueFrom(this.userManagementService.getUserByPhone(phoneNumber));
      return !!user;
    } catch (error) {
      console.error('Error checking if phone exists:', error);
      return false;
    }
  }
}
