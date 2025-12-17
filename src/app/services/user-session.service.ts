import { Injectable } from '@angular/core';
import { Storage } from '@ionic/storage-angular';
import { BehaviorSubject, Observable } from 'rxjs';
import { firstValueFrom } from 'rxjs';
import { FirebaseAuthService } from './firebase-auth.service';
import { UserManagementService, UserProfile } from './user-management.service';

export interface StoredUserData {
  uid: string;
  email: string;
  name?: string;
  lastLogin: Date;
  isAuthenticated: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class UserSessionService {
  private _storage: Storage | null = null;
  private _userData = new BehaviorSubject<StoredUserData | null>(null);
  private _isInitialized = false;

  constructor(
    private storage: Storage,
    private authService: FirebaseAuthService,
    private userManagementService: UserManagementService
  ) {
    this.init();
  }

  async init() {
    const storage = await this.storage.create();
    this._storage = storage;
    await this.loadStoredUserData();
    this._isInitialized = true;
    
    // Listen to Firebase auth state changes
    this.authService.onAuthStateChanged((user) => {
      if (user) {
        console.log('UserSessionService: Auth state changed - user logged in:', user.uid);
        this.initializeUserSession();
      } else {
        console.log('UserSessionService: Auth state changed - user logged out');
        this.clearUserData();
      }
    });
  }

  // Get current user data as observable
  get userData$(): Observable<StoredUserData | null> {
    return this._userData.asObservable();
  }

  // Get current user data synchronously
  get currentUserData(): StoredUserData | null {
    return this._userData.value;
  }

  // Get current user ID
  get currentUserId(): string | null {
    const userData = this._userData.value;
    return userData?.uid || null;
  }

  // Check if user is authenticated
  get isAuthenticated(): boolean {
    const userData = this._userData.value;
    return userData?.isAuthenticated || false;
  }

  // Initialize user session from Firebase auth
  async initializeUserSession(): Promise<void> {
    try {
      const firebaseUser = this.authService.getCurrentUser();
      
      if (firebaseUser) {
        console.log('UserSessionService: Firebase user found:', firebaseUser.uid);
        
        // Get user profile from Firestore
        const userProfile = await firstValueFrom(this.userManagementService.getUserProfile(firebaseUser.uid));
        
        if (userProfile) {
          // Update last login time in Firestore when session is restored
          await this.userManagementService.updateLastLogin(firebaseUser.uid);
          console.log('UserSessionService: Last login time updated in Firestore');
          
          const userData: StoredUserData = {
            uid: firebaseUser.uid,
            email: firebaseUser.email || '',
            name: userProfile.name,
            lastLogin: new Date(),
            isAuthenticated: true
          };

          await this.storeUserData(userData);
          console.log('UserSessionService: User session initialized successfully');
        } else {
          console.log('UserSessionService: User profile not found in Firestore');
          await this.clearUserData();
        }
      } else {
        console.log('UserSessionService: No Firebase user found');
        await this.clearUserData();
      }
    } catch (error) {
      console.error('UserSessionService: Error initializing user session:', error);
      await this.clearUserData();
    }
  }

  // Store user data in local storage
  private async storeUserData(userData: StoredUserData): Promise<void> {
    if (!this._storage) {
      console.error('UserSessionService: Storage not initialized');
      return;
    }

    try {
      await this._storage.set('userData', userData);
      this._userData.next(userData);
      console.log('UserSessionService: User data stored successfully');
    } catch (error) {
      console.error('UserSessionService: Error storing user data:', error);
    }
  }

  // Load user data from local storage
  private async loadStoredUserData(): Promise<void> {
    if (!this._storage) {
      console.error('UserSessionService: Storage not initialized');
      return;
    }

    try {
      const storedData = await this._storage.get('userData');
      if (storedData) {
        // Check if stored data is still valid (not expired)
        const lastLogin = new Date(storedData.lastLogin);
        const now = new Date();
        const hoursSinceLogin = (now.getTime() - lastLogin.getTime()) / (1000 * 60 * 60);

        // If more than 24 hours have passed, clear the data
        if (hoursSinceLogin > 24) {
          console.log('UserSessionService: Stored user data expired, clearing');
          await this.clearUserData();
        } else {
          this._userData.next(storedData);
          console.log('UserSessionService: Stored user data loaded:', storedData.uid);
        }
      }
    } catch (error) {
      console.error('UserSessionService: Error loading stored user data:', error);
    }
  }

  // Clear user data from local storage
  async clearUserData(): Promise<void> {
    if (!this._storage) {
      console.error('UserSessionService: Storage not initialized');
      return;
    }

    try {
      await this._storage.remove('userData');
      this._userData.next(null);
      console.log('UserSessionService: User data cleared');
    } catch (error) {
      console.error('UserSessionService: Error clearing user data:', error);
    }
  }

  // Update user data (e.g., after profile update)
  async updateUserData(updates: Partial<StoredUserData>): Promise<void> {
    const currentData = this._userData.value;
    if (currentData) {
      const updatedData = { ...currentData, ...updates };
      await this.storeUserData(updatedData);
    }
  }

  // Refresh user session (re-authenticate with Firebase)
  async refreshUserSession(): Promise<void> {
    console.log('UserSessionService: Refreshing user session');
    await this.initializeUserSession();
  }

  // Check if storage is initialized
  get isStorageInitialized(): boolean {
    return this._isInitialized;
  }

  // Wait for storage to be initialized
  async waitForInitialization(): Promise<void> {
    while (!this._isInitialized) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
}
