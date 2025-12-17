import { Component, OnInit } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { PdfGenerationService } from '../services/pdf-generation.service';
import { UserProfile } from '../services/user-management.service';

@Component({
  selector: 'app-test-pdf',
  templateUrl: './test-pdf.page.html',
  styleUrls: ['./test-pdf.page.scss'],
  standalone: false,
})
export class TestPdfPage implements OnInit {
  isGenerating = false;
  pdfUrl: SafeResourceUrl | null = null;
  pdfBlob: Blob | null = null;

  constructor(
    private pdfGenerationService: PdfGenerationService,
    private sanitizer: DomSanitizer
  ) {}

  ngOnInit() {
    console.log('TestPdfPage initialized');
  }

  async generateTestPDF() {
    this.isGenerating = true;
    
    try {
      // Create sample user profile
      const sampleUser: UserProfile = {
        uid: 'test-user-123',
        name: 'John Doe',
        email: 'john.doe@example.com',
        phoneNumber: '+91 9876543210',
        panNumber: 'ABCDE1234F',
        password: 'hashedpassword',
        createdAt: new Date('2024-01-15'),
        updatedAt: new Date(),
        purchasedSubscriptions: ['travesting-exclusive'],
        subscriptionDetails: [],
        isActive: true,
        aadhaarVerified: true,
        aadhaarVerificationDate: new Date('2024-01-15')
      };

      // Create sample service details
      const serviceDetails = {
        serviceId: 'travesting-exclusive',
        serviceName: 'Travesting Exclusive',
        planName: 'Yearly Plan',
        amount: 12999,
        purchaseDate: new Date(),
        validityPeriod: '1 Year'
      };

      // Create sample payment details
      const paymentDetails = {
        amount: 12999,
        paymentId: 'pay_test_123456789',
        paymentDate: new Date(),
        websiteUrl: 'www.travestingmoney.com'
      };

      console.log('Generating test PDF...');
      
      // Generate PDF
      const pdfData = await this.pdfGenerationService.generateAgreementPdf(
        sampleUser,
        serviceDetails,
        paymentDetails
      );

      // Convert Uint8Array to Blob
      this.pdfBlob = new Blob([pdfData], { type: 'application/pdf' });
      
      // Create URL for viewing
      const objectUrl = URL.createObjectURL(this.pdfBlob);
      this.pdfUrl = this.sanitizer.bypassSecurityTrustResourceUrl(objectUrl);
      
      console.log('PDF generated successfully!', objectUrl);
      
    } catch (error) {
      console.error('Error generating PDF:', error);
      alert('Error generating PDF. Check console for details.');
    } finally {
      this.isGenerating = false;
    }
  }

  downloadPDF() {
    if (this.pdfBlob) {
      const url = URL.createObjectURL(this.pdfBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'test-agreement.pdf';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
  }
}
