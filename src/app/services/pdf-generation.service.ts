import { Injectable } from '@angular/core';
import jsPDF from 'jspdf';
import { UserProfile } from './user-management.service';
import { HttpClient } from '@angular/common/http';

export interface ServiceDetails {
  serviceId: string;
  serviceName: string;
  planName: string;
  amount: number;
  purchaseDate: Date;
  validityPeriod: string;
}

export interface PaymentDetails {
  amount: number;
  paymentId: string;
  paymentDate: Date;
  websiteUrl: string;
  orderId?: string; // Optional order ID from Razorpay
}

export interface AgreementData {
  userProfile: UserProfile;
  serviceDetails: ServiceDetails;
  paymentDetails: PaymentDetails;
}

@Injectable({
  providedIn: 'root'
})
export class PdfGenerationService {
  constructor(private http: HttpClient) { }

  async generateAgreementPdf(
    user: UserProfile,
    serviceDetails: ServiceDetails,
    paymentDetails: PaymentDetails
  ): Promise<Uint8Array> {
    // Create PDF with compression enabled to reduce file size
    const pdf = new jsPDF({
      compress: true
    });
    let yPosition = 20;

    // Add header with logo
    yPosition = await this.addHeader(pdf, yPosition);
    
    // Add main title
    yPosition = this.addMainTitle(pdf, yPosition);
    
    // Add research analyst details
    yPosition = this.addResearchAnalystDetails(pdf, yPosition);
    
    // Add complete terms and conditions with all content
    yPosition = this.addCompleteTermsAndConditions(pdf, user, serviceDetails, paymentDetails, yPosition);
    
    // Add signature section with embedded signature
    yPosition = await this.addSignatureSectionWithImage(pdf, yPosition);
    
    // Add footer
    this.addFooter(pdf);

    return new Uint8Array(pdf.output('arraybuffer'));
  }

  private async addHeader(pdf: jsPDF, yStart: number): Promise<number> {
 
    
   
    
    // Add logo to top right corner
    try {
      const logoImage = await this.loadLogoImage();
      if (logoImage) {
        const pageWidth = pdf.internal.pageSize.width;
        const logoWidth = 90;
        const logoHeight = 25;
        const logoX = pageWidth - logoWidth - 4; // 20px margin from right edge
        const logoY = yStart - 15; // Slightly above the text
        
        // Use PNG format to preserve colors and transparency
        pdf.addImage(logoImage, 'PNG', logoX, logoY, logoWidth, logoHeight);
      }
    } catch (error) {
      console.error('Error loading logo image:', error);
    }
    
    return yStart + 20;
  }

  private addMainTitle(pdf: jsPDF, yStart: number): number {
    pdf.setFontSize(14);
    pdf.setFont('helvetica', 'bold');
    const text = 'TERMS AND CONDITIONS OF RESEARCH ANALYST SERVICES';
    const textWidth = pdf.getTextWidth(text);
    const pageWidth = pdf.internal.pageSize.width;
    const x = (pageWidth - textWidth) / 2;
    pdf.text(text, x, yStart);
    
    // Add underline manually
    const underlineY = yStart + 2;
    pdf.line(x, underlineY, x + textWidth, underlineY);
    
    return yStart + 15;
  }

  private addResearchAnalystDetails(pdf: jsPDF, yStart: number): number {
    pdf.setFontSize(10);
    pdf.setFont('helvetica', 'normal');
    
    const details = [
      'Omkar Sunil Kadam Proprietor of Travestingmoney ("Research Analyst" or \'RA"), is SEBI Registered Research Analyst',
      'bearing Registration No. INH000014836, enlisted with Research Analyst Administration and Supervisory Body',
      '(RAASB)- BSE Limited having its Enlistment No. as 6037.',
      '',
      'Pursuant to SEBI (Research Analysts) Regulations, 2014, applicable Guidelines, Master Circular and circulars',
      'issued thereunder, RA is hereby disclosing below Terms & Conditions and Undertakings:',
      '',
      'This document outlines the mandatory terms and conditions governing the relationship between the client',
      '(as detailed in Schedule 1) and the Research Analyst (RA). By subscribing to or availing of research services',
      'provided by the RA, the client confirms their acceptance of these terms and conditions at their sole discretion.'
    ];

    let yPos = yStart;
    details.forEach(line => {
      pdf.text(line, 20, yPos);
      yPos += 5;
    });

    return yPos + 10;
  }

  private addCompleteTermsAndConditions(pdf: jsPDF, user: UserProfile, serviceDetails: ServiceDetails, paymentDetails: PaymentDetails, yStart: number): number {
    pdf.setFontSize(10);
    pdf.setFont('helvetica', 'normal');
    let yPos = yStart;
    
    // Add all content exactly as in the markdown file
    const content = [
      '1. Acceptance of Research Services',
      '',
      'The client confirms that he/she has elected to subscribe the research service of the RA at his/her sole discretion.',
      '',
      'The RA confirms that the research services rendered shall be in accordance with the applicable provisions as outlined in the SEBI (Research Analysts) Regulations, 2014 (RA Regulations).',
      '',
      '2. Obligations on RA and Client',
      '',
      'Both the RA and the client shall be bound by SEBI Act, RA Regulations, and all the applicable regulations, rules, and notifications issued by SEBI or the Government of India, as may be in force from time to time.',
      '',
      '3. Client Information and KYC Requirements',
      '',
      '• The client agrees to provide complete and accurate information as required by the RA for Know Your Customer (KYC) compliance, including any details as mandated by SEBI or RAASB from time to time.',
      '',
      '• The RA will collect, store, upload and verify KYC records in accordance with SEBI guidelines through a KYC Registration Agency (KRA) as specified from time to time.',
      '',
      '4. Standard Terms of Service',
      '',
      'By subscribing to the research services, the client confirms the following:',
      '',
      'i. "I/We have read and understood the terms and conditions applicable to a research analyst as defined under regulation 2(1)(u) of the SEBI (Research Analyst) Regulations, 2014, including the fee structure."',
      '',
      'ii. "I/We are subscribing to the research services for our own benefits and consumption, and any reliance placed on the research report provided by research analyst shall be as per our own judgement and assessment of the conclusions contained in the research report."',
      '',
      'iii. "I/We understand that –',
      '',
      '    i. Any investment made based on the recommendations in the research report are subject to market risk.',
      '',
      '    ii. Recommendations in the research report do not provide any assurance of returns.',
      '',
      '    iii. There is no recourse to claim any losses incurred on the investments made based on the recommendations in the research report"',
      '',
      'By agreeing to render the research services, the RA declares the following:',
      '',
      'i. It is duly registered with SEBI as an RA under the SEBI (Research Analysts) Regulations, 2014 and its registration details are –',
      '',
      '   o Registration number- INH000014836',
      '',
      '   o Registration date- Febraury 09, 2024',
      '',
      'ii. It has registration and the qualifications required to render the research services as contemplated under the RA Regulations and the same are valid and subsisting;',
      '',
      'iii. The services provided do not conflict with or violate any applicable law or agreement.',
      '',
      'iv. The maximum fee charged by the RA is Rs. 1.51 lakhs per annum per family of clients.',
      '',
      'v. Recommendations provided by the RA do not provide any assurance of returns.',
      '',
      'vi. RA is not engaged in any other professional or business activity that could compromise the independence or objectivity of their research services.',
      '',
      '6. Fees and Payment Terms',
      '',
      'The client agrees to pay the fees for the research services as mutually agreed upon, along with applicable statutory charges. The Scope of service and fee details are enclosed as Annexure 1.',
      '',
      'The subscription fees shall be paid in advance, provided the advance amount is not more than that for a period one year only, as permitted by SEBI.',
      '',
      'Fees shall be payable by way of direct credit to the designated bank account/s through channels like Net Banking/Debit Card/NEFT/ RTGS/ IMPS/ UPI/ eNACH mandate/ any other acceptable mode as per the RA regulations. Payment may also be processed though payment gateway services opted by RA from time to time. The fees shall not be accepted in cash.',
      '',
      'An Option of payment through SEBI authorised \'Centralised Fee Collection Mechanism (CeFCoM) is available with every investor. If client likes to opt for \'Centralised Fee Collection Mechanism (CeFCoM)\', an email request for the same may be sent to RA for processing of same.',
      '',
      '7. Risk Factors',
      '',
      '• Investments in securities carry inherent market risks, including potential loss of capital.',
      '',
      '• Historical performance of recommendations is not indicative of future returns.',
      '',
      '• The client must independently assess the suitability of investment decisions based on the research reports provided.',
      '',
      '• Registration granted by SEBI/ BSE, and certification from NISM in no way guarantee performance of the RA (intermediary) or provide any assurance of returns to the clients.',
      '',
      '8. Conflict of Interest',
      '',
      '• The RA shall comply with all the applicable regulations/ circulars/ directions as specified by SEBI from time to time in relation to disclosure and mitigation of any actual or potential conflicts of interest.',
      '',
      '• Any actual or potential conflict of interest will be disclosed transparently to the client as and when identified. Disclosures with respect to material information of the RA is described in Annexure 2.',
      '',
      '9. Termination of Services and Refunds',
      '',
      '• The RA reserves the right to suspend or terminate services in the event of suspension or cancellation of their SEBI registration and',
      '',
      '• In case of cancellation of SEBI Registration, RA shall refund the pro-rata fees for the remaining subscription period to the client on suspension or termination of services.',
      '',
      '• In case of Suspension of certificate of registration for more than 60 (sixty) days, RA shall refund the pro-rata fees for the remaining subscription period to the client on suspension or termination of services.',
      '',
      '• Remaining subscription period shall be period from the effective date of cancellation/ suspension to end of the subscription period.',
      '',
      '10. Grievance Redressal and Dispute Resolution',
      '',
      '- Clients may escalate grievances related to deficiencies in services as mentioned below to the RA\'s designated person-',
      '',
      '  o Non-receipt of research report, or',
      '',
      '  o Missing pages or inability to download the entire report, or',
      '',
      '  o Any other deficiency in the research services provide by RA',
      '',
      '- Contact details of designated person for escalation of grievances are as below-',
      '',
      'Contact details:',
      '',
      '  o Name- Omkar Sunil Kadam',
      '',
      '  o Email Id: contact@travestingmoney.com',
      '',
      '  o Contact No. : +91 91758 15888',
      '',
      '• RA shall redress grievances of the client in a timely and transparent manner.',
      '',
      '• RA shall resolve grievances within seven business working days or as specified by SEBI under RA Regulations.',
      '',
      '• In case you are not satisfied with our response you can lodge your grievance with SEBI at https://scores.sebi.gov.in/ or you may also write to any of the offices of SEBI. SCORES may be accessed thorough SCORES mobile application as well, same can be downloaded from below link: https://play.google.com/store/apps/details?id=com.ionicframework.sebi236330',
      '',
      '• Disputes between the RA and the client may be resolved through arbitration or any other modes or mechanism as specified by SEBI from time to time.',
      '',
      'ODR Portal could be accessed, if unsatisfied with the response. Your attention is drawn to the SEBI circular no. SEBI/HO/OIAE/OIAE_IAD-1/P/CIR/2023/131 dated July 31, 2023, on "Online Resolution of Disputes in the Indian Securities Market". A common Online Dispute Resolution Portal ("ODR Portal") which harnesses conciliation and online arbitration for resolution of disputes arising in the Indian Securities Market has been established. ODR Portal can be accessed via the following link - https://smartodr.in/',
      '',
      '11. Mandatory Notices',
      '',
      'Clients are advised and requested to familiarize themselves with SEBI\'s guidelines, including the Do\'s and Don\'ts while dealing with RAs, as specified in SEBI\'s Master Circular No. SEBI/HO/MIRSD-POD-1/P/CIR/2024/49 dated May 21, 2024, or as updated by SEBI from time to time.',
      '',
      'Link to Master circular for reference- https://www.sebi.gov.in/sebi_data/attachdocs/may2024/1716290553655.pdf',
      '',
      '12. Most Important Terms and Conditions (MITC)',
      '',
      '• These terms and conditions, and consent thereon are for the research services provided by the Research Analyst (RA) and RA cannot execute/carry out any trade (purchase/sell transaction) on behalf of, the client. Thus, the clients are advised not to permit RA to execute any trade on their behalf.',
      '',
      '• The fee charged by RA to the client will be subject to the maximum of amount prescribed by SEBI/ Research Analyst Administration and Supervisory Body (RAASB) from time to time (applicable only for Individual and HUF Clients).',
      '',
      'Note:',
      '',
      '1. The current fee limit is Rs 1,51,000/- per annum per family of client for all research services of the RA.',
      '',
      '2. The fee limit does not include statutory charges.',
      '',
      '3. The fee limits do not apply to a non-individual client / accredited investor.',
      '',
      '• RA may charge fees in advance if agreed by the client. Such advance shall not exceed the period stipulated by SEBI; presently it is one year. In case of pre-mature termination of the RA services by either the client or the RA, the client shall be entitled to seek refund of proportionate fees only for unexpired period.',
      '',
      '• Fees to RA may be paid by the client through any of the specified modes like cheque, online bank transfer, UPI, etc. Cash payment is not allowed. Optionally the client can make payments through Centralized Fee Collection Mechanism (CeFCoM) managed by BSE Limited (i.e. currently recognized RAASB).',
      '',
      '• The RA is required to abide by the applicable regulations/ circulars/ directions specified by SEBI and RAASB from time to time in relation to disclosure and mitigation of any actual or potential conflict of interest. The RA will endeavor to promptly inform the client of any conflict of interest that may affect the services being rendered to the client.',
      '',
      '• Any assured/guaranteed/fixed returns schemes or any other schemes of similar nature are prohibited by law. No scheme of this nature shall be offered to the client by the RA.',
      '',
      '• The RA cannot guarantee returns, profits, accuracy, or risk-free investments from the use of the RA\'s research services. All opinions, projections, estimates of the RA are based on the analysis of available data under certain assumptions as of the date of preparation/publication of research report.',
      '',
      '• Any investment made based on recommendations in research reports are subject to market risks, and recommendations do not provide any assurance of returns. There is no recourse to claim any losses incurred on the investments made based on the recommendations in the research report. Any reliance placed on the research report provided by the RA shall be as per the client\'s own judgement and assessment of the conclusions contained in the research report.',
      '',
      '• The SEBI registration, Enlistment with RAASB, and NISM certification do not guarantee the performance of the RA or assure any returns to the client.',
      '',
      '• For any grievances,',
      '',
      '  Step 1: The client should first contact the RA using the details on its website or following contact details: https://travestingmoney.com/compliance.html',
      '',
      'Contact details:',
      '',
      '  o Name- Omkar Sunil Kadam',
      '',
      '  o Email Id: contact@travestingmoney.com',
      '',
      '  o Contact No. : +91 91758 15888',
      '',
      '  o Website:- https://www.travestingmoney.com',
      '',
      '  Step 2: If the resolution is unsatisfactory, the client can also lodge grievances through SEBI\'s SCORES platform at www.scores.sebi.gov.in',
      '',
      '  Step 3: The client may also consider the Online Dispute Resolution (ODR) through the Smart ODR portal at https://smartodr.in',
      '',
      '• Clients are required to keep contact details, including email id and mobile number/s updated with the RA at all times.',
      '',
      'The RA shall never ask for the client\'s login credentials and OTPs for the client\'s Trading Account Demat Account and Bank Account. Never share such information with anyone including RA.',
      '',
      '13. In regards of the latest SEBI circular SEBI/HO/MIRSD/MIRSD-PoD/P/CIR/2025/81 dated June 2, 2025, pertaining to the Revised Investor Charter Research Analysts (Ras), Investor Charter is attached as Annexure 3',
      '',
      'Acknowledgment',
      '',
      'By availing of the research services, the client confirms their consent to the above terms and conditions and acknowledges their understanding of the rights and obligations outlined herein.',
      '',
      'For and on behalf of client- Signatures:',
      '',
      'Authorised Signatory',
      '',
      'Schedule 1 DETAILS OF CLIENT',
      '',
      'DETAILS OF RESEARCH ANALYST',
      '',
      'Annexure 1',
      '',
      'Scope of Service and Fee Schedule',
      '',
      'Scope of Service',
      '',
      'Validity of Service :- 1 Year',
      '',
      'Fee Schedule- (Add website link)',
      '',
      'Fee Schedule: Rs. ' + serviceDetails.amount.toLocaleString() + ' (Paid via ' + paymentDetails.websiteUrl + ')',
      'Payment ID: ' + paymentDetails.paymentId,
      'Payment Date: ' + paymentDetails.paymentDate.toLocaleDateString(),
      '',
      'Disclosure Document',
      '',
      '1. Descriptions about "Research Analyst"',
      '',
      '• History, Present business and Background',
      '',
      'Research Analyst is registered with SEBI as Research Analyst with Registration No. INH000014836, BSE Membership No. 6037. The firm got its registration on Feb 09, 2024 and is engaged in research and recommendation Services.',
      '',
      'The focus of Research Analyst is to provide research and recommendations services to the clients. Analyst aligns its interests with those of the client and seeks to provide the best suited services.',
      '',
      '• Terms and conditions of Research and Recommendation Services',
      '',
      'Terms and conditions of Research and Recommendation Services are detailed in the terms and condition document. Please refer to the same for details.',
      '',
      '• Disciplinary history',
      '',
      '1. No penalties have been issued by SEBI under the SEBI Act or Regulations made there under against the Research Analyst relating to Research Analyst services.',
      '2. There are no pending material litigations or legal proceedings, findings of inspections or investigations for which action has been taken or initiated by any regulatory authority against the Research Analyst or its employees.',
      '',
      'Details of its associates',
      '',
      'No associates',
      '',
      '2. Disclosures with respect to Research and Recommendations Services',
      '- Research Analyst or his associate or his relative may have financial interest or actual / beneficial ownership of one per cent or more in the securities recommended in its personal portfolio at the end of the month immediately preceding the date of publication of the research report or date of the public appearance. Details of the same may be referred through the disclosures made at the time of advice.',
      '- There are no actual or potential conflicts of interest arising from any connection of Research Analyst or his associate or his relative to or association with any issuer of products/ securities, including any material information or facts that might compromise its objectivity or independence in the carrying on of Research Analyst services. Such conflict of interest shall be disclosed to the client as and when they arise.',
      '- Research Analyst or its associates have not received any compensation from the subject company in past 12 months.',
      '- Research Analyst or its employee or its associates have not managed or co- managed the public offering of Subject Company in past 12 months.',
      '- Research Analyst or its associates have not received any compensation for investment banking or merchant banking of brokerage services from the subject company in past 12 months.',
      '- Research Analyst or its employee or its associates have not received any compensation or other benefits from the subject company or third party in connection with the research report or research recommendations.',
      '- Research Analyst or its associates have not received any compensation for products or services from the subject company in past 12 months.',
      '- Research Analyst or its associates have not received any compensation or other benefits from the Subject Company or 3rd party in connection with the research report/ recommendation.',
      '- The subject company was not a client of Research Analyst or its associates during twelve months preceding the date of distribution of the research report and recommendation services provided.',
      '- Research Analysts or its associates has not served as an officer, director or employee of the subject company.',
      '- Research Analysts has not been engaged in market making activity of the subject company',
      '- The research analyst is not using artificial intelligence tools for preparation of the research report.',
      '',
      'Statutory Disclaimers:',
      '',
      '"Investment in securities market are subject to market risks. Read all the related documents carefully before investing. Registration granted by SEBI, membership of BSE and certification from NISM in no way guarantee performance of the intermediary or provide any assurance of returns to investors"',
      '',
      'Annexure 3',
      '',
      '1. Vision and Mission Statements for investors',
      '',
      '• Vision',
      '',
      'Invest with knowledge & safety.',
      '',
      '• Mission',
      '',
      'Every investor should be able to invest in right investment products based on their needs, manage and monitor them to meet their goals, access reports and enjoy financial wellness.',
      '',
      '2. Details of business transacted by the Research Analyst with respect to the investors',
      '',
      '• To publish research report based on the research activities of the RA',
      '',
      '• To provide an independent unbiased view on securities.',
      '',
      '• To offer unbiased recommendation, disclosing the financial interests in recommended securities.',
      '',
      '• To provide research recommendation, based on analysis of publicly available information and known observations.',
      '',
      '• To conduct audit annually',
      '',
      '• To ensure that all advertisements are in adherence to the provisions of the Advertisement Code for Research Analysts.',
      '• To maintain records of interactions, with all clients including prospective clients (prior to onboarding), where any conversation related to the research services has taken place.',
      '',
      '3. Details of services provided to investors (No Indicative Timelines)',
      '',
      '• Onboarding of Clients',
      '',
      '  • Sharing of terms and conditions of research services',
      '',
      '  • Completing KYC of fee paying clients',
      '',
      '• Disclosure to Clients:',
      '',
      '  • To disclose, information that is material for the client to make an informed decision, including details of its business activity, disciplinary history, the terms and conditions of research services, details of associates, risks and conflicts of interest, if any',
      '  • To disclose the extent of use of Artificial Intelligence tools in providing research services',
      '  • To disclose, while distributing a third party research report, any material conflict of interest of such third party research provider or provide web address that directs a recipient to the relevant disclosures',
      '  • To disclose any conflict of interest of the activities of providing research services with other activities of the research analyst.',
      '• To distribute research reports and recommendations to the clients without discrimination.',
      '• To maintain confidentiality w.r.t publication of the research report until made available in the public domain.',
      '• To respect data privacy rights of clients and take measures to protect unauthorized use of their confidential information',
      '• To disclose the timelines for the services provided by the research analyst to clients and ensure adherence to the said timelines',
      '• To provide clear guidance and adequate caution notice to clients when providing recommendations for dealing in complex and high-risk financial products/services',
      '• To treat all clients with honesty and integrity',
      '• To ensure confidentiality of information shared by clients unless such information is required to be provided in furtherance of discharging legal obligations or a client has provided specific consent to share such information',
      '',
      '4. Details of grievance redressal mechanism and how to access it',
      '',
      '1. Investor can lodge complaint/grievance against Research Analyst in the following ways: Mode of filing the complaint with research analyst',
      'In case of any grievance / complaint, an investor may approach the concerned Research Analyst who shall strive to redress the grievance immediately, but not later than 21 days of the receipt of the grievance.',
      '',
      'Mode of filing the complaint on SCORES or with Research Analyst Administration and Supervisory Body (RAASB)',
      '',
      '1. SCORES 2.0 (a web based centralized grievance redressal system of SEBI for facilitating effective grievance redressal in time-bound manner)',
      '',
      '(https://scores.sebi.gov.in)',
      '',
      'Two level review for complaint/grievance against Research Analyst:',
      '',
      '• First review done by designated body (RAASB)',
      '',
      '• Second review done by SEBI',
      '',
      '2. Email to designated email ID of RAASB',
      '',
      '2. If the Investor is not satisfied with the resolution provided by the Market Participants, then the Investor has the option to file the complaint/ grievance on SMARTODR platform for its resolution through online conciliation or arbitration.',
      '',
      'With regard to physical complaints, investors may send their complaints to:',
      '',
      'Office of Investor Assistance and Education, Securities and Exchange Board of India, SEBI Bhavan, Plot No. C4-A, \'G\' Block, Bandra-Kurla Complex, Bandra (E), Mumbai - 400 051',
      '',
      '5. Rights of investors',
      '',
      '• Right to Privacy and Confidentiality',
      '',
      '• Right to Transparent Practices',
      '',
      '• Right to fair and Equitable Treatment',
      '',
      '• Right to Adequate Information',
      '',
      '• Right to Initial and Continuing Disclosure',
      '',
      '-Right to receive information about all the statutory and regulatory disclosures',
      '',
      '• Right to Fair & True Advertisement',
      '',
      '• Right to Awareness about Service Parameters and Turnaround Times',
      '',
      '• Right to be informed of the timelines for each service',
      '',
      '• Right to be Heard and Satisfactory Grievance Redressal',
      '',
      '• Right to have timely redressal',
      '',
      '• Right to Exit from Financial product or service in accordance with the terms and conditions agreed with the research analyst',
      '',
      '• Right to receive clear guidance and caution notice when dealing in Complex and High- Risk Financial Products and Services',
      '',
      '• Additional Rights to vulnerable consumers',
      '',
      '- Right to get access to services in a suitable manner even if differently abled',
      '',
      '• Right to provide feedback on the financial products and services used',
      '',
      '• Right against coercive, unfair, and one-sided clauses in financial agreements',
      '',
      '6. Expectations from the investors (Responsibilities of investors)',
      '',
      '• Do\'s',
      '',
      '1. Always deal with SEBI registered Research Analyst.',
      '',
      '2. Ensure that the Research Analyst has a valid registration certificate.',
      '',
      '3. Check for SEBI registration number.',
      'Please refer to the list of all SEBI registered Research Analyst which is available on SEBI website in the following link: (https://www.sebi.gov.in/sebiweb/other/OtherAction.do?doRecognisedFpi=yes&intmId=14)',
      '',
      '4. Always pay attention towards disclosures made in the research reports before investing.',
      '',
      '5. Pay your Research Analyst through banking channels only and maintain duly signed receipts mentioning the details of your payments. You may make payment of fees through Centralized Fee Collection Mechanism (CeFCoM) of RAASB if research analyst has opted for the mechanism. (Applicable for fee paying clients only)',
      '6. Before buying/ selling securities or applying in public offer, check for the research recommendation provided by your Research Analyst.',
      '7. Ask all relevant questions and clear your doubts with your Research Analyst before acting on recommendation.',
      '8. Seek clarifications and guidance on research recommendations from your Research Analyst, especially if it involves complex and high risk financial products and services.',
      '9. Always be aware that you have the right to stop availing the service of a Research Analyst as per the terms of service agreed between you and your Research Analyst.',
      '10. Always be aware that you have the right to provide feedback to your Research Analyst in respect of the services received.',
      '11. Always be aware that you will not be bound by any clause, prescribed by the research analyst, which is contravening any regulatory provisions.',
      '12. Inform SEBI about Research Analyst offering assured or guaranteed returns',
      '',
      '• Don\'ts',
      '',
      '1. Do not provide funds for investment to the Research Analyst.',
      '',
      '2. Don\'t fall prey to luring advertisements or market rumours.',
      '',
      '3. Do not get attracted to limited period discount or other incentive, gifts, etc. offered by Research Analyst.',
      '',
      '4. Do not share login credential and password of your trading, demat or bank accounts with the Research Analyst.'
    ];

    content.forEach(line => {
      // Check if we need a new page
      if (yPos > 280) {
        pdf.addPage();
        yPos = 20;
      }
      
      // Replace bullet points with dashes for better PDF compatibility
      const cleanLine = line.replace(/•/g, '-');
      
      // Check if line is a numbered section header (starts with number followed by period) or Annexure header
      if (cleanLine.match(/^\d+\.\s/) || cleanLine.match(/^Annexure\s+\d+/)) {
        pdf.setFont('helvetica', 'bold');
        yPos = this.addWrappedText(pdf, cleanLine, 20, yPos, 170);
        pdf.setFont('helvetica', 'normal'); // Reset to normal font
      } else if (cleanLine === 'Schedule 1 DETAILS OF CLIENT') {
        // Add client details table
        pdf.setFont('helvetica', 'bold');
        yPos = this.addWrappedText(pdf, cleanLine, 20, yPos, 170);
        pdf.setFont('helvetica', 'normal');
        
        const clientData = {
          'Full Name': user.name,
          'Entity Type': 'Individual',
          'Authorised Signatory (in case of non-individual)': 'N/A',
          'Residential/ Registered Address': 'NOT Necessary',
          'Email ID': user.email,
          'Mobile No.': user.phoneNumber,
          'PAN': user.panNumber
        };
        
        yPos = this.addTable(pdf, clientData, 20, yPos + 5, 170);
      } else if (cleanLine === 'DETAILS OF RESEARCH ANALYST') {
        // Add research analyst details table
        pdf.setFont('helvetica', 'bold');
        yPos = this.addWrappedText(pdf, cleanLine, 20, yPos, 170);
        pdf.setFont('helvetica', 'normal');
        
        const analystData = {
          'Full Name': 'Omkar Sunil Kadam Proprietor of Travestingmoney',
          'Entity Type': 'Individual',
          'Registration No.': 'INH000014836',
          'BSE Enlistment No.': '6037',
          'Trade Name': 'Travestingmoney',
          'Residential/ Registered Address': '319 4 Karanje Peth, Komath Chauk, Satara, Maharashtra, 415002',
          'Contact No.': '7774043746',
          'Email No.': 'oskadamofficial@gmail.com'
        };
        
        yPos = this.addTable(pdf, analystData, 20, yPos + 5, 170);
      } else {
        // Check if line contains URLs and make them clickable
        const urlRegex = /(https?:\/\/[^\s]+)/g;
        const urls = cleanLine.match(urlRegex);
        
        if (urls && urls.length > 0) {
          yPos = this.addTextWithClickableUrls(pdf, cleanLine, 20, yPos, 170);
        } else {
          // No URLs in this line, render normally with wrapping
          pdf.setTextColor(0, 0, 0); // Black color for regular text
          yPos = this.addWrappedText(pdf, cleanLine, 20, yPos, 170);
        }
      }
    });

    return yPos + 10;
  }

  private addWrappedText(pdf: jsPDF, text: string, x: number, y: number, maxWidth: number): number {
    const lines = pdf.splitTextToSize(text, maxWidth);
    let currentY = y;
    
    lines.forEach((line: string) => {
      // Check if we need a new page
      if (currentY > 280) {
        pdf.addPage();
        currentY = 20;
      }
      pdf.text(line, x, currentY);
      currentY += 5;
    });
    
    return currentY;
  }

  private addTextWithClickableUrls(pdf: jsPDF, text: string, x: number, y: number, maxWidth: number): number {
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const parts = text.split(urlRegex);
    let currentX = x;
    let currentY = y;
    let lineWidth = 0;
    
    parts.forEach((part) => {
      if (part.match(urlRegex)) {
        // This is a URL
        const url = part;
        const urlWidth = pdf.getTextWidth(url);
        
        // Check if URL fits on current line
        if (lineWidth + urlWidth > maxWidth) {
          currentY += 5;
          currentX = x;
          lineWidth = 0;
          
          // Check if we need a new page
          if (currentY > 280) {
            pdf.addPage();
            currentY = 20;
          }
        }
        
        pdf.setTextColor(0, 0, 255); // Blue color for links
        pdf.textWithLink(url, currentX, currentY, { url: url });
        currentX += urlWidth;
        lineWidth += urlWidth;
      } else {
        // This is regular text - split into words for proper wrapping
        const words = part.split(' ');
        
        words.forEach((word) => {
          const wordWidth = pdf.getTextWidth(word + ' ');
          
          // Check if word fits on current line
          if (lineWidth + wordWidth > maxWidth) {
            currentY += 5;
            currentX = x;
            lineWidth = 0;
            
            // Check if we need a new page
            if (currentY > 280) {
              pdf.addPage();
              currentY = 20;
            }
          }
          
          pdf.setTextColor(0, 0, 0); // Black color for regular text
          pdf.text(word + ' ', currentX, currentY);
          currentX += wordWidth;
          lineWidth += wordWidth;
        });
      }
    });
    
    return currentY + 5;
  }

  private addTable(pdf: jsPDF, data: {[key: string]: string}, x: number, y: number, maxWidth: number): number {
    const lineHeight = 6;
    let currentY = y;
    
    // Add table border
    pdf.setDrawColor(0, 0, 0);
    pdf.setLineWidth(0.5);
    
    // Calculate column widths
    const labelWidth = maxWidth * 0.4;
    const valueWidth = maxWidth * 0.6;
    
    // Draw table header
    pdf.setFillColor(240, 240, 240);
    pdf.rect(x, currentY, maxWidth, lineHeight, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9);
    pdf.text('Field', x + 2, currentY + 4);
    pdf.text('Details', x + labelWidth + 2, currentY + 4);
    currentY += lineHeight;
    
    // Draw table rows
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    
    Object.entries(data).forEach(([label, value]) => {
      // Draw row border
      pdf.line(x, currentY, x + maxWidth, currentY);
      pdf.line(x, currentY, x, currentY + lineHeight);
      pdf.line(x + labelWidth, currentY, x + labelWidth, currentY + lineHeight);
      pdf.line(x + maxWidth, currentY, x + maxWidth, currentY + lineHeight);
      
      // Add content
      pdf.text(label, x + 2, currentY + 4);
      
      // Handle long values with wrapping
      const wrappedValue = pdf.splitTextToSize(value, valueWidth - 4);
      if (Array.isArray(wrappedValue)) {
        pdf.text(wrappedValue[0], x + labelWidth + 2, currentY + 4);
        if (wrappedValue.length > 1) {
          currentY += lineHeight;
          pdf.text(wrappedValue[1], x + labelWidth + 2, currentY + 4);
        }
      } else {
        pdf.text(wrappedValue, x + labelWidth + 2, currentY + 4);
      }
      
      currentY += lineHeight;
    });
    
    // Draw bottom border
    pdf.line(x, currentY, x + maxWidth, currentY);
    
    return currentY + 5;
  }


  private async addSignatureSectionWithImage(pdf: jsPDF, yStart: number): Promise<number> {
    console.log('Signature section starting at Y position:', yStart);
    
    // Check if we need a new page for signature section - be more conservative
    if (yStart > 200) {
      console.log('Creating new page for signature section');
      pdf.addPage();
      yStart = 20;
    }
    
    // Ensure we have enough space for the entire signature section
    const requiredSpace = 100; // Approximate space needed for signature section
    if (yStart + requiredSpace > 280) {
      console.log('Creating new page due to insufficient space');
      pdf.addPage();
      yStart = 20;
    }
    
    console.log('Final signature section Y position:', yStart);
    
    pdf.setFontSize(12);
    pdf.setFont('helvetica', 'bold');
    pdf.text('ACKNOWLEDGMENT', 20, yStart);
    
    pdf.setFontSize(10);
    pdf.setFont('helvetica', 'normal');
    let yPos = yStart + 10;
    
    pdf.text('By availing of the research services, the client confirms their consent to the above terms and', 20, yPos);
    yPos += 5;
    pdf.text('conditions and acknowledges their understanding of the rights and obligations outlined herein.', 20, yPos);
    yPos += 15;
    
    // Client signature section
    pdf.setFont('helvetica', 'bold');
    pdf.text('For and on behalf of client - Signatures:', 20, yPos);
    yPos += 10;
    
    // Store the starting Y position for both signature sections
    const signatureStartY = yPos;
    
    pdf.setFont('helvetica', 'normal');
    pdf.text('Client Signature:', 20, signatureStartY);
    
    // Add current date for client signature
    const currentDate = new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
    pdf.text(`Date: ${currentDate}`, 20, signatureStartY + 15);
    
    // Add valid signature image and text
    try {
      const validImage = await this.loadValidImage();
      console.log('Valid image loaded:', !!validImage);
      if (validImage) {
        // Add "SIGNATURE VALID" text in bold above the image
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(10);
        pdf.text('SIGNATURE VALID', 20, signatureStartY + 30);
        
        // Add the valid checkmark image (use JPEG format since we compressed to JPEG)
        pdf.addImage(validImage, 'JPEG', 20, signatureStartY + 35, 20, 20);
        console.log('Valid image added to PDF');
      } else {
        pdf.text('Signature: _______________', 20, signatureStartY + 25);
        console.log('Valid image not found, using text signature');
      }
    } catch (error) {
      console.error('Error loading valid image:', error);
      pdf.text('Signature: _______________', 20, signatureStartY + 25);
    }
    
    // Authorized signatory section (aligned with client section)
    pdf.setFont('helvetica', 'bold');
    pdf.text('AUTHORIZED SIGNATORY:', 120, signatureStartY);
    
    pdf.setFont('helvetica', 'normal');
    pdf.text(`Date: ${currentDate}`, 120, signatureStartY + 15);
    
    // Try to embed the signature image
    try {
      const signatureImage = await this.loadSignatureImage();
      console.log('Signature image loaded:', !!signatureImage);
      if (signatureImage) {
        // Use PNG format to preserve colors and transparency
        pdf.addImage(signatureImage, 'PNG', 120, signatureStartY + 20, 60, 35);
        console.log('Signature image added to PDF');
      } else {
        pdf.text('(Digital Signature)', 120, signatureStartY + 25);
        console.log('Signature image not found, using text signature');
      }
    } catch (error) {
      console.error('Error loading signature image:', error);
      pdf.text('(Digital Signature)', 120, signatureStartY + 25);
    }
    
    // Update yPos to the bottom of both signature sections
    yPos = signatureStartY + 60;
    
    pdf.setFontSize(8);
    pdf.text('Omkar Sunil Kadam', 120, yPos);
    pdf.text('Proprietor, Travestingmoney', 120, yPos + 5);
    pdf.text('SEBI Registration No.: INH000014836', 120, yPos + 10);
    pdf.text('BSE Enlistment No.: 6037', 120, yPos + 15);
    
    return yPos + 25;
  }

  /**
   * Compress and resize image to reduce PDF file size
   */
  private async compressImage(blob: Blob, maxWidth: number, maxHeight: number, quality: number = 0.8): Promise<string | null> {
    return new Promise((resolve) => {
      try {
        const img = new Image();
        const reader = new FileReader();
        
        reader.onload = (e) => {
          try {
            img.onload = () => {
              try {
                // Calculate new dimensions while maintaining aspect ratio
                let width = img.width;
                let height = img.height;
                
                if (width > maxWidth || height > maxHeight) {
                  const ratio = Math.min(maxWidth / width, maxHeight / height);
                  width = width * ratio;
                  height = height * ratio;
                }
                
                // Create canvas and draw resized image
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                
                if (!ctx) {
                  console.error('Could not get canvas context for image compression');
                  resolve(null);
                  return;
                }
                
                ctx.drawImage(img, 0, 0, width, height);
                
                // Convert to JPEG with compression (smaller file size than PNG)
                const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
                resolve(compressedDataUrl);
              } catch (error) {
                console.error('Error compressing image:', error);
                resolve(null);
              }
            };
            
            img.onerror = () => {
              console.error('Error loading image for compression');
              resolve(null);
            };
            
            img.src = e.target?.result as string;
          } catch (error) {
            console.error('Error in image reader onload:', error);
            resolve(null);
          }
        };
        
        reader.onerror = () => {
          console.error('Error reading blob for compression');
          resolve(null);
        };
        
        reader.readAsDataURL(blob);
      } catch (error) {
        console.error('Error initializing image compression:', error);
        resolve(null);
      }
    });
  }

  /**
   * Compress and resize image while preserving PNG format (for logo and signature)
   * This preserves transparency and original colors
   */
  private async compressImageAsPNG(blob: Blob, maxWidth: number, maxHeight: number): Promise<string | null> {
    return new Promise((resolve) => {
      try {
        const img = new Image();
        const reader = new FileReader();
        
        reader.onload = (e) => {
          try {
            img.onload = () => {
              try {
                // Calculate new dimensions while maintaining aspect ratio
                let width = img.width;
                let height = img.height;
                
                if (width > maxWidth || height > maxHeight) {
                  const ratio = Math.min(maxWidth / width, maxHeight / height);
                  width = width * ratio;
                  height = height * ratio;
                }
                
                // Create canvas and draw resized image
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                
                if (!ctx) {
                  console.error('Could not get canvas context for image compression');
                  resolve(null);
                  return;
                }
                
                // Preserve transparency by clearing canvas first
                ctx.clearRect(0, 0, width, height);
                ctx.drawImage(img, 0, 0, width, height);
                
                // Convert to PNG to preserve transparency and colors
                const compressedDataUrl = canvas.toDataURL('image/png');
                resolve(compressedDataUrl);
              } catch (error) {
                console.error('Error compressing image as PNG:', error);
                resolve(null);
              }
            };
            
            img.onerror = () => {
              console.error('Error loading image for PNG compression');
              resolve(null);
            };
            
            img.src = e.target?.result as string;
          } catch (error) {
            console.error('Error in image reader onload:', error);
            resolve(null);
          }
        };
        
        reader.onerror = () => {
          console.error('Error reading blob for PNG compression');
          resolve(null);
        };
        
        reader.readAsDataURL(blob);
      } catch (error) {
        console.error('Error initializing PNG image compression:', error);
        resolve(null);
      }
    });
  }

  private async loadSignatureImage(): Promise<string | null> {
    try {
      const response = await this.http.get('/assets/signature.png', { responseType: 'blob' }).toPromise();
      if (response) {
        // Compress signature image as PNG: max 200x200px (preserves colors and transparency)
        return await this.compressImageAsPNG(response, 200, 200);
      }
    } catch (error) {
      console.error('Error loading signature image:', error);
    }
    return null;
  }

  private async loadLogoImage(): Promise<string | null> {
    try {
      const response = await this.http.get('/assets/icon/logo.png', { responseType: 'blob' }).toPromise();
      if (response) {
        // Compress logo image as PNG: max 150x50px (preserves colors and transparency)
        return await this.compressImageAsPNG(response, 150, 50);
      }
    } catch (error) {
      console.error('Error loading logo image:', error);
    }
    return null;
  }

  private async loadValidImage(): Promise<string | null> {
    try {
      const response = await this.http.get('/assets/valid.png', { responseType: 'blob' }).toPromise();
      if (response) {
        // Compress valid checkmark image: max 50x50px, JPEG quality 0.85
        return await this.compressImage(response, 50, 50, 0.85);
      }
    } catch (error) {
      console.error('Error loading valid image:', error);
    }
    return null;
  }

  private addFooter(pdf: jsPDF): void {
    const pageHeight = pdf.internal.pageSize.height;
    const pageWidth = pdf.internal.pageSize.width;
    
    pdf.setFontSize(8);
    pdf.setFont('helvetica', 'normal');
    
    // Add page number
    const pageNum = pdf.getNumberOfPages();
    for (let i = 1; i <= pageNum; i++) {
      pdf.setPage(i);
      pdf.text(`Page ${i} of ${pageNum}`, pageWidth - 30, pageHeight - 10);
    }
    
    // Add disclaimer
    pdf.setPage(pageNum);
    pdf.setFontSize(7);
    pdf.text('Investment in securities market are subject to market risks. Read all the related documents', 20, pageHeight - 20);
    pdf.text('carefully before investing. Registration granted by SEBI, membership of BSE and certification', 20, pageHeight - 15);
    pdf.text('from NISM in no way guarantee performance of the intermediary or provide any assurance', 20, pageHeight - 10);
    pdf.text('of returns to investors.', 20, pageHeight - 5);
  }
}