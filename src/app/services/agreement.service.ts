import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, firstValueFrom } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { PdfGenerationService, ServiceDetails, PaymentDetails } from './pdf-generation.service';
import { UserProfile } from './user-management.service';

export interface AgreementUploadResponse {
  success: boolean;
  data: {
    viewUrl: string;
    downloadUrl: string;
    fileName: string;
  };
}

export interface AgreementData {
  viewUrl: string;
  downloadUrl: string;
  fileName: string;
  generatedDate: Date;
  serviceId: string;
  paymentId?: string;
  orderId?: string;
}

@Injectable({
  providedIn: 'root'
})
export class AgreementService {
  constructor(
    private http: HttpClient,
    private pdfGenerationService: PdfGenerationService
  ) { }

  /**
   * Upload agreement PDF to server
   */
  uploadAgreementPDF(pdfData: Uint8Array, userId: string, serviceId: string): Observable<AgreementUploadResponse> {
    const formData = new FormData();
    const blob = new Blob([pdfData], { type: 'application/pdf' });
    formData.append('pdf', blob, `agreement_${userId}_${serviceId}.pdf`);
    formData.append('userId', userId);
    formData.append('serviceId', serviceId);

    // Use relative URL in development to leverage proxy, absolute URL in production
    const url = environment.production 
      ? `${environment.apiUrl}/api/agreements/upload`
      : '/api/agreements/upload';

    return this.http.post<AgreementUploadResponse>(url, formData);
  }

  /**
   * Generate and upload agreement PDF
   */
  async generateAndUploadAgreement(
    userProfile: UserProfile,
    serviceDetails: ServiceDetails,
    paymentDetails: PaymentDetails
  ): Promise<AgreementData> {
    try {
      // Generate PDF
      console.log('AgreementService: Generating agreement PDF...');
      const pdfData = await this.pdfGenerationService.generateAgreementPdf(
        userProfile,
        serviceDetails,
        paymentDetails
      );

      // Upload PDF to server
      console.log('AgreementService: Uploading agreement PDF to server...');
      const uploadResponse = await firstValueFrom(this.uploadAgreementPDF(
        pdfData,
        userProfile.uid,
        serviceDetails.serviceId
      ));

      if (!uploadResponse || !uploadResponse.success) {
        throw new Error('Failed to upload agreement PDF');
      }

      // Construct full URLs
      const viewUrl = uploadResponse.data.viewUrl.startsWith('http')
        ? uploadResponse.data.viewUrl
        : `${environment.apiUrl}${uploadResponse.data.viewUrl}`;
      
      const downloadUrl = uploadResponse.data.downloadUrl.startsWith('http')
        ? uploadResponse.data.downloadUrl
        : `${environment.apiUrl}${uploadResponse.data.downloadUrl}`;

      const agreementData: AgreementData = {
        viewUrl: viewUrl,
        downloadUrl: downloadUrl,
        fileName: uploadResponse.data.fileName,
        generatedDate: new Date(),
        serviceId: serviceDetails.serviceId,
        paymentId: paymentDetails.paymentId,
        orderId: paymentDetails.orderId || paymentDetails.paymentId // Use orderId if available, otherwise use paymentId
      };

      console.log('AgreementService: Agreement generated and uploaded successfully:', agreementData.fileName);
      return agreementData;
    } catch (error) {
      console.error('AgreementService: Error generating and uploading agreement:', error);
      throw error;
    }
  }
}

