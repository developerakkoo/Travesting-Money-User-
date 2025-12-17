import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class ErrorMessageService {

  /**
   * Converts Firebase/auth errors to user-friendly messages
   */
  getFriendlyErrorMessage(error: any): string {
    if (!error) {
      return 'An unexpected error occurred. Please try again.';
    }

    // Handle error objects with code property (Firebase errors)
    const errorCode = error.code || error.error?.code || '';
    const errorMessage = error.message || error.error?.message || String(error);

    // Firebase Auth Error Codes
    const errorMessages: { [key: string]: string } = {
      // Authentication Errors
      'auth/invalid-email': 'Please enter a valid email address.',
      'auth/user-disabled': 'This account has been disabled. Please contact support.',
      'auth/user-not-found': 'No account found with this email address. Please check your email or sign up.',
      'auth/wrong-password': 'Incorrect password. Please try again or reset your password.',
      'auth/email-already-in-use': 'An account with this email already exists. Please sign in instead.',
      'auth/weak-password': 'Password is too weak. Please use at least 6 characters.',
      'auth/operation-not-allowed': 'This operation is not allowed. Please contact support.',
      'auth/too-many-requests': 'Too many failed attempts. Please try again later or reset your password.',
      'auth/network-request-failed': 'Network error. Please check your internet connection and try again.',
      'auth/invalid-credential': 'Invalid email or password. Please check your credentials and try again.',
      'auth/invalid-verification-code': 'Invalid verification code. Please try again.',
      'auth/invalid-verification-id': 'Verification session expired. Please try again.',
      'auth/code-expired': 'Verification code has expired. Please request a new one.',
      
      // Firestore Errors
      'permission-denied': 'You do not have permission to perform this action.',
      'unavailable': 'Service is temporarily unavailable. Please try again later.',
      'deadline-exceeded': 'Request timed out. Please try again.',
      'unauthenticated': 'Please sign in to continue.',
      'not-found': 'The requested resource was not found.',
      'already-exists': 'This record already exists.',
      'failed-precondition': 'Operation cannot be completed. Please check your data and try again.',
      'aborted': 'Operation was cancelled. Please try again.',
      'out-of-range': 'Invalid input. Please check your data and try again.',
      'unimplemented': 'This feature is not available yet.',
      'internal': 'An internal error occurred. Please try again later.',
      'data-loss': 'Data error occurred. Please try again.',
      'resource-exhausted': 'Service limit reached. Please try again later.',
      
      // Storage Errors
      'storage/unauthorized': 'You do not have permission to access this file.',
      'storage/canceled': 'Upload was cancelled.',
      'storage/unknown': 'An unknown error occurred during file operation.',
      'storage/invalid-argument': 'Invalid file. Please check the file and try again.',
      'storage/not-found': 'File not found.',
      'storage/quota-exceeded': 'Storage quota exceeded. Please contact support.',
      
      // Generic HTTP Errors
      '400': 'Invalid request. Please check your input and try again.',
      '401': 'Authentication required. Please sign in.',
      '403': 'Access denied. You do not have permission for this action.',
      '404': 'Resource not found. Please check the URL and try again.',
      '500': 'Server error. Please try again later.',
      '503': 'Service unavailable. Please try again later.',
    };

    // Check for exact error code match
    if (errorCode && errorMessages[errorCode]) {
      return errorMessages[errorCode];
    }

    // Check for partial matches (e.g., "auth/" prefix)
    if (errorCode) {
      const partialMatch = Object.keys(errorMessages).find(key => 
        errorCode.includes(key) || key.includes(errorCode)
      );
      if (partialMatch) {
        return errorMessages[partialMatch];
      }
    }

    // Check error message for common patterns
    const lowerMessage = errorMessage.toLowerCase();
    
    if (lowerMessage.includes('email already in use') || lowerMessage.includes('email-already-in-use')) {
      return 'An account with this email already exists. Please sign in instead.';
    }
    
    if (lowerMessage.includes('invalid email') || lowerMessage.includes('invalid-email')) {
      return 'Please enter a valid email address.';
    }
    
    if (lowerMessage.includes('wrong password') || lowerMessage.includes('wrong-password') || lowerMessage.includes('invalid password')) {
      return 'Incorrect password. Please try again or reset your password.';
    }
    
    if (lowerMessage.includes('user not found') || lowerMessage.includes('user-not-found')) {
      return 'No account found with this email address. Please check your email or sign up.';
    }
    
    if (lowerMessage.includes('network') || lowerMessage.includes('connection')) {
      return 'Network error. Please check your internet connection and try again.';
    }
    
    if (lowerMessage.includes('timeout') || lowerMessage.includes('timed out')) {
      return 'Request timed out. Please try again.';
    }
    
    if (lowerMessage.includes('permission') || lowerMessage.includes('unauthorized')) {
      return 'You do not have permission to perform this action.';
    }
    
    if (lowerMessage.includes('quota') || lowerMessage.includes('limit')) {
      return 'Service limit reached. Please try again later.';
    }

    // If no match found, return a generic friendly message
    return 'An error occurred. Please try again. If the problem persists, contact support.';
  }

  /**
   * Gets a user-friendly error message with a title
   */
  getFriendlyError(error: any): { title: string; message: string } {
    const message = this.getFriendlyErrorMessage(error);
    
    // Determine title based on error type
    const errorCode = error?.code || error?.error?.code || '';
    const lowerCode = errorCode.toLowerCase();
    
    let title = 'Error';
    
    if (lowerCode.includes('auth') || lowerCode.includes('login') || lowerCode.includes('sign')) {
      title = 'Authentication Error';
    } else if (lowerCode.includes('network') || lowerCode.includes('connection')) {
      title = 'Connection Error';
    } else if (lowerCode.includes('permission') || lowerCode.includes('unauthorized')) {
      title = 'Access Denied';
    } else if (lowerCode.includes('timeout') || lowerCode.includes('deadline')) {
      title = 'Request Timeout';
    } else if (lowerCode.includes('storage') || lowerCode.includes('file')) {
      title = 'File Error';
    } else if (lowerCode.includes('payment') || lowerCode.includes('razorpay')) {
      title = 'Payment Error';
    }
    
    return { title, message };
  }
}

