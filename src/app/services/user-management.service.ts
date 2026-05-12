import { Injectable } from '@angular/core';
import { Firestore, doc, setDoc, getDoc, updateDoc, collection, query, where, getDocs, arrayUnion, arrayRemove, docData } from '@angular/fire/firestore';
import { Observable, from, of } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';

export interface SubscriptionDetail {
  serviceId: string;
  purchaseDate: Date;
  expiryDate: Date;
  status: 'active' | 'expired' | 'pending';
  plan: 'yearly';
  amount: number;
  paymentId?: string;
  orderId?: string;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  phoneNumber: string;
  panNumber: string;
  password: string; // Note: In production, consider if you really need to store password
  aadhaarNumber?: string | null; // New field - allow null
  aadhaarVerified?: boolean; // New field
  aadhaarVerificationDate?: Date | null; // New field - allow null
  kycSessionId?: string; // New field
  createdAt: Date;
  updatedAt: Date;
  purchasedSubscriptions: string[]; // Keep for backward compatibility
  subscriptionDetails: SubscriptionDetail[]; // New detailed subscription tracking
  isActive: boolean;
  lastLoginAt?: Date;
  agreementUrls?: Array<{
    viewUrl?: string;
    downloadUrl?: string;
    fileName?: string;
    generatedDate: Date;
    serviceId?: string;
    paymentId?: string;
    orderId?: string;
    envelopeId?: string;
    signingStatus?: string;
    actionUrl?: string;
    signedAt?: Date;
  }>;
}

export interface UserRegistrationData {
  name: string;
  email: string;
  phoneNumber: string;
  panNumber: string;
  password: string;
  aadhaarNumber?: string; // New field
  kycVerified?: boolean; // KYC verification status
}

@Injectable({
  providedIn: 'root'
})
export class UserManagementService {

  constructor(private firestore: Firestore) { }

  /**
   * Create a new user profile in Firestore after successful Firebase Auth registration
   */
  async createUserProfile(uid: string, userData: UserRegistrationData): Promise<void> {
    try {
      console.log('=== CREATING USER PROFILE ===');
      console.log('UID:', uid);
      console.log('User Data:', {
        name: userData.name,
        email: userData.email,
        phoneNumber: userData.phoneNumber,
        aadhaarNumber: userData.aadhaarNumber,
        kycVerified: userData.kycVerified
      });
      
      const userProfile: UserProfile = {
        uid,
        name: userData.name,
        email: userData.email,
        phoneNumber: userData.phoneNumber,
        panNumber: userData.panNumber,
        password: userData.password, // Consider hashing or removing this in production
        aadhaarNumber: userData.aadhaarNumber || null, // Use null instead of undefined
        aadhaarVerified: userData.kycVerified || !!userData.aadhaarNumber, // Set verification status based on KYC flag or Aadhaar number
        aadhaarVerificationDate: (userData.kycVerified || userData.aadhaarNumber) ? new Date() : null, // Use null instead of undefined
        createdAt: new Date(),
        updatedAt: new Date(),
        purchasedSubscriptions: [], // Empty array for new users
        subscriptionDetails: [], // Empty array for new users
        isActive: true
      };

      console.log('User Profile to be created:', userProfile);
      
      const userRef = doc(this.firestore, 'users', uid);
      await setDoc(userRef, userProfile);
      
      console.log('User profile created successfully:', uid);
    } catch (error) {
      console.error('Error creating user profile:', error);
      throw error;
    }
  }

  /**
   * Get user profile by UID
   */
  getUserProfile(uid: string): Observable<UserProfile | null> {
    const userRef = doc(this.firestore, 'users', uid);
    return docData(userRef, { idField: 'uid' }).pipe(
      map(data => {
        if (data) {
          const userData = data as UserProfile;
          
          // Convert subscription details timestamps to Date objects
          const subscriptionDetails = userData.subscriptionDetails?.map(sub => ({
            ...sub,
            purchaseDate: sub.purchaseDate instanceof Date ? sub.purchaseDate : (sub.purchaseDate as any).toDate(),
            expiryDate: sub.expiryDate instanceof Date ? sub.expiryDate : (sub.expiryDate as any).toDate()
          })) || [];
          
          // Convert Firestore timestamps to Date objects
          return {
            ...userData,
            createdAt: userData.createdAt instanceof Date ? userData.createdAt : (userData.createdAt as any).toDate(),
            updatedAt: userData.updatedAt instanceof Date ? userData.updatedAt : (userData.updatedAt as any).toDate(),
            lastLoginAt: userData.lastLoginAt instanceof Date ? userData.lastLoginAt : 
                        (userData.lastLoginAt as any)?.toDate() || undefined,
            subscriptionDetails
          };
        }
        return null;
      })
    );
  }

  /**
   * Update user profile
   */
  async updateUserProfile(uid: string, updates: Partial<UserProfile>): Promise<void> {
    try {
      const userRef = doc(this.firestore, 'users', uid);
      const updateData = {
        ...updates,
        updatedAt: new Date()
      };
      
      await updateDoc(userRef, updateData);
      console.log('User profile updated successfully:', uid);
    } catch (error) {
      console.error('Error updating user profile:', error);
      throw error;
    }
  }

  /**
   * Update user's last login time
   */
  async updateLastLogin(uid: string): Promise<void> {
    try {
      const userRef = doc(this.firestore, 'users', uid);
      await updateDoc(userRef, {
        lastLoginAt: new Date(),
        updatedAt: new Date()
      });
      console.log('UserManagementService: Last login updated for user:', uid);
    } catch (error) {
      console.error('Error updating last login:', error);
      // Don't throw error for login time updates as it's not critical
    }
  }

  /**
   * Update user's last activity time (called when user performs actions)
   * This is a lighter operation that doesn't require full profile update
   */
  async updateLastActivity(uid: string): Promise<void> {
    try {
      const userRef = doc(this.firestore, 'users', uid);
      await updateDoc(userRef, {
        lastLoginAt: new Date() // Use lastLoginAt for simplicity
      });
    } catch (error) {
      console.error('Error updating last activity:', error);
      // Don't throw error for activity updates as it's not critical
    }
  }

  /**
   * Add a subscription to user's purchased subscriptions with purchase date
   */
  async addSubscription(uid: string, subscriptionId: string, amount: number, paymentId?: string, orderId?: string): Promise<void> {
    try {
      const userRef = doc(this.firestore, 'users', uid);
      const currentDate = new Date();
      const expiryDate = new Date(currentDate.getTime() + 365 * 24 * 60 * 60 * 1000); // 1 year from purchase
      
      // Create subscription detail object with payment details
      const subscriptionDetail: SubscriptionDetail = {
        serviceId: subscriptionId,
        purchaseDate: currentDate,
        expiryDate: expiryDate,
        status: 'active',
        plan: 'yearly',
        amount: amount,
        paymentId: paymentId,
        orderId: orderId
      };

      // Get current user profile to update subscription details
      const userDoc = await getDoc(userRef);
      if (!userDoc.exists()) {
        throw new Error('User profile not found');
      }

      const userData = userDoc.data() as any;
      const currentSubscriptionDetails = userData.subscriptionDetails || [];
      
      // Check if subscription already exists and update it, or add new one
      const existingIndex = currentSubscriptionDetails.findIndex((sub: any) => sub.serviceId === subscriptionId);
      
      if (existingIndex >= 0) {
        // Update existing subscription with payment details
        currentSubscriptionDetails[existingIndex] = {
          ...currentSubscriptionDetails[existingIndex],
          ...subscriptionDetail
        };
      } else {
        // Add new subscription
        currentSubscriptionDetails.push(subscriptionDetail);
      }

      await updateDoc(userRef, {
        purchasedSubscriptions: arrayUnion(subscriptionId), // Keep for backward compatibility
        subscriptionDetails: currentSubscriptionDetails,
        updatedAt: currentDate
      });
      
      console.log('Subscription added successfully:', {
        subscriptionId,
        purchaseDate: currentDate,
        expiryDate: expiryDate,
        status: 'active',
        amount,
        paymentId,
        orderId
      });
    } catch (error) {
      console.error('Error adding subscription:', error);
      throw error;
    }
  }

  /**
   * Remove a subscription from user's purchased subscriptions
   */
  async removeSubscription(uid: string, subscriptionId: string): Promise<void> {
    try {
      const userRef = doc(this.firestore, 'users', uid);
      
      // Get current user profile to update subscription details
      const userDoc = await getDoc(userRef);
      if (!userDoc.exists()) {
        throw new Error('User profile not found');
      }

      const userData = userDoc.data() as any;
      const currentSubscriptionDetails = userData.subscriptionDetails || [];
      
      // Remove subscription from details array
      const updatedSubscriptionDetails = currentSubscriptionDetails.filter((sub: any) => sub.serviceId !== subscriptionId);

      await updateDoc(userRef, {
        purchasedSubscriptions: arrayRemove(subscriptionId), // Keep for backward compatibility
        subscriptionDetails: updatedSubscriptionDetails,
        updatedAt: new Date()
      });
      
      console.log('Subscription removed successfully:', subscriptionId);
    } catch (error) {
      console.error('Error removing subscription:', error);
      throw error;
    }
  }

  /**
   * Add agreement URL to user's profile
   */
  async addAgreementUrl(
    uid: string,
    agreementData: {
      viewUrl?: string;
      downloadUrl?: string;
      fileName?: string;
      generatedDate: Date;
      serviceId: string;
      paymentId?: string;
      orderId?: string;
      envelopeId?: string;
      signingStatus?: string;
      actionUrl?: string;
      signedAt?: Date;
    }
  ): Promise<void> {
    try {
      const userRef = doc(this.firestore, 'users', uid);
      
      // Get current user profile
      const userDoc = await getDoc(userRef);
      if (!userDoc.exists()) {
        throw new Error('User profile not found');
      }

      const userData = userDoc.data() as any;
      const currentAgreementUrls = userData.agreementUrls || [];
      
      // Add new agreement URL to array
      const updatedAgreementUrls = [...currentAgreementUrls, agreementData];

      await updateDoc(userRef, {
        agreementUrls: updatedAgreementUrls,
        updatedAt: new Date()
      });
      
      console.log('Agreement URL added successfully:', {
        fileName: agreementData.fileName,
        serviceId: agreementData.serviceId
      });
    } catch (error) {
      console.error('Error adding agreement URL:', error);
      throw error;
    }
  }

  /**
   * Check if user has a specific subscription
   */
  hasSubscription(uid: string, subscriptionId: string): Observable<boolean> {
    return this.getUserProfile(uid).pipe(
      map(profile => {
        if (!profile) return false;
        return profile.purchasedSubscriptions.includes(subscriptionId);
      })
    );
  }

  /**
   * Get user by email
   */
  getUserByEmail(email: string): Observable<UserProfile | null> {
    const usersRef = collection(this.firestore, 'users');
    const q = query(usersRef, where('email', '==', email));
    
    return from(getDocs(q)).pipe(
      map(querySnapshot => {
        if (!querySnapshot.empty) {
          const doc = querySnapshot.docs[0];
          const data = doc.data() as UserProfile;
          return {
            ...data,
            createdAt: data.createdAt instanceof Date ? data.createdAt : (data.createdAt as any).toDate(),
            updatedAt: data.updatedAt instanceof Date ? data.updatedAt : (data.updatedAt as any).toDate(),
            lastLoginAt: data.lastLoginAt instanceof Date ? data.lastLoginAt : 
                        (data.lastLoginAt as any)?.toDate() || undefined
          };
        }
        return null;
      })
    );
  }

  /**
   * Get user by phone number
   */
  getUserByPhone(phoneNumber: string): Observable<UserProfile | null> {
    const usersRef = collection(this.firestore, 'users');
    const q = query(usersRef, where('phoneNumber', '==', phoneNumber));
    
    return from(getDocs(q)).pipe(
      map(querySnapshot => {
        if (!querySnapshot.empty) {
          const doc = querySnapshot.docs[0];
          const data = doc.data() as UserProfile;
          return {
            ...data,
            createdAt: data.createdAt instanceof Date ? data.createdAt : (data.createdAt as any).toDate(),
            updatedAt: data.updatedAt instanceof Date ? data.updatedAt : (data.updatedAt as any).toDate(),
            lastLoginAt: data.lastLoginAt instanceof Date ? data.lastLoginAt : 
                        (data.lastLoginAt as any)?.toDate() || undefined
          };
        }
        return null;
      })
    );
  }

  /**
   * Deactivate user account
   */
  async deactivateUser(uid: string): Promise<void> {
    try {
      const userRef = doc(this.firestore, 'users', uid);
      await updateDoc(userRef, {
        isActive: false,
        updatedAt: new Date()
      });
      console.log('User deactivated successfully:', uid);
    } catch (error) {
      console.error('Error deactivating user:', error);
      throw error;
    }
  }

  /**
   * Reactivate user account
   */
  async reactivateUser(uid: string): Promise<void> {
    try {
      const userRef = doc(this.firestore, 'users', uid);
      await updateDoc(userRef, {
        isActive: true,
        updatedAt: new Date()
      });
      console.log('User reactivated successfully:', uid);
    } catch (error) {
      console.error('Error reactivating user:', error);
      throw error;
    }
  }

}
