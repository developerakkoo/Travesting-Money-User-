import { Component, EventEmitter, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-user-consent',
  standalone: true,
  imports: [CommonModule, IonicModule, FormsModule],
  template: `
    <ion-card>
      <ion-card-header>
        <ion-card-title>KYC Verification Consent</ion-card-title>
        <ion-card-subtitle>Important Information About Your Data</ion-card-subtitle>
      </ion-card-header>
      
      <ion-card-content>
        <div class="consent-content">
          <h3>What is KYC Verification?</h3>
          <p>KYC (Know Your Customer) verification is a mandatory process to verify your identity using your Aadhaar details through DigiLocker.</p>
          
          <h3>What Data Will Be Collected?</h3>
          <ul>
            <li>Your Aadhaar number</li>
            <li>Your name as per Aadhaar</li>
            <li>Your date of birth</li>
            <li>Your address</li>
          </ul>
          
          <h3>How It Works?</h3>
          <ol>
            <li>You'll be redirected to DigiLocker for secure verification</li>
            <li>You'll need to authenticate using your Aadhaar-linked mobile number</li>
            <li>Your verified details will be securely stored</li>
            <li>This process ensures compliance with regulatory requirements</li>
          </ol>
          
          <h3>Data Security & Privacy</h3>
          <p>Your data is encrypted and stored securely. We comply with all data protection regulations and never share your information with unauthorized parties.</p>
          
          <div class="consent-checkbox">
            <ion-checkbox [(ngModel)]="userConsent" labelPlacement="end">
              I understand and consent to the KYC verification process
            </ion-checkbox>
          </div>
          
          <div class="consent-checkbox">
            <ion-checkbox [(ngModel)]="privacyConsent" labelPlacement="end">
              I agree to the Privacy Policy and Terms of Service
            </ion-checkbox>
          </div>
        </div>
        
        <ion-button 
          expand="block" 
          (click)="proceedWithKYC()"
          [disabled]="!canProceed()"
          color="primary">
          Proceed with KYC Verification
        </ion-button>
        
        <ion-button 
          expand="block" 
          (click)="declineKYC()"
          fill="outline"
          color="medium">
          Decline (Account Creation Will Be Limited)
        </ion-button>
      </ion-card-content>
    </ion-card>
  `,
  styles: [`
    .consent-content {
      text-align: left;
      margin-bottom: 20px;
    }
    
    .consent-content h3 {
      color: var(--ion-color-primary);
      margin-top: 20px;
      margin-bottom: 10px;
    }
    
    .consent-content p, .consent-content li {
      line-height: 1.6;
      margin-bottom: 8px;
    }
    
    .consent-content ul, .consent-content ol {
      margin-left: 20px;
      margin-bottom: 15px;
    }
    
    .consent-checkbox {
      margin: 15px 0;
      padding: 10px;
      background: var(--ion-color-light);
      border-radius: 8px;
    }
    
    ion-button {
      margin-top: 10px;
    }
  `]
})
export class UserConsentComponent {
  @Output() consentGiven = new EventEmitter<void>();
  @Output() consentDeclined = new EventEmitter<void>();
  
  userConsent = false;
  privacyConsent = false;

  canProceed(): boolean {
    return this.userConsent && this.privacyConsent;
  }

  proceedWithKYC() {
    if (this.canProceed()) {
      this.consentGiven.emit();
    }
  }

  declineKYC() {
    this.consentDeclined.emit();
  }
}
