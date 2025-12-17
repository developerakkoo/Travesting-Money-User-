import { Injectable } from '@angular/core';
import { 
  Firestore, 
  collection, 
  collectionData, 
  query, 
  orderBy, 
  where,
  Timestamp,
  addDoc,
  doc,
  setDoc
} from '@angular/fire/firestore';
import { Observable, map } from 'rxjs';

export interface StockAction {
  id: string;
  type: 'AVERAGING' | 'PARTIAL_BOOKING';
  date: string;
  entryPrice: number;
  entryRangeMin: number;
  entryRangeMax: number;
  note?: string;
}

export interface StockRecommendation {
  id: string;
  stockName: string;
  stockSymbol: string;
  stockExchange?: string;
  recommendation: 'BUY' | 'SELL' | 'HOLD';
  currentPrice: number;
  targetPrice: number;
  reason: string;
  createdAt: Timestamp;
  createdBy: string;
  userId: string;
  // New fields from Firestore
  entryPrice?: number;
  entryRangeMax?: number;
  entryRangeMin?: number;
  // Additional fields for UI compatibility
  livePrice?: number;
  stopLoss?: number;
  riskLevel?: 'low' | 'medium' | 'high';
  category?: 'swing' | 'intraday' | 'long-term';
  adminName?: string;
  totalReturns?: number;
  returnsDays?: number;
  status?: 'active' | 'target-hit' | 'stop-loss' | 'profit-booked' | 'expired';
  tradeDetails?: string;
  researchReportUrl?: string;
  upsidePotential?: number;
  durationText?: string;
  profitEarned?: string;
  isMarkedForDeletion?: boolean;
  actions?: StockAction[];
}

@Injectable({
  providedIn: 'root'
})
export class StockRecommendationsService {

  // Static October 2025 recommendations (not stored in Firestore)
  private staticOctoberRecommendations: StockRecommendation[] = [];

  constructor(private firestore: Firestore) {
    this.initializeStaticRecommendations();
  }

  /**
   * Initialize static October 2025 recommendations
   */
  private initializeStaticRecommendations(): void {
    const parseDate = (dateTimeStr: string): Date => {
      const [datePart, timePart] = dateTimeStr.split(' | ');
      const [day, month, year] = datePart.split('/');
      const [time, period] = timePart.trim().split(' ');
      const [hours, minutes] = time.split(':');
      
      let hour24 = parseInt(hours, 10);
      if (period && period.toLowerCase() === 'pm' && hour24 !== 12) {
        hour24 += 12;
      } else if (period && period.toLowerCase() === 'am' && hour24 === 12) {
        hour24 = 0;
      }
      
      return new Date(parseInt(year, 10), parseInt(month, 10) - 1, parseInt(day, 10), hour24, parseInt(minutes, 10));
    };

    const recommendations = [
      {
        stockName: 'Marine Electricals Ltd.',
        stockSymbol: 'MARINE',
        stockExchange: 'NSE',
        recommendation: 'BUY' as const,
        entryPrice: 219,
        exitPrice: 231.5,
        currentPrice: 219,
        targetPrice: 250,
        stopLoss: 213,
        reason: 'Stock idea: 1-6. Stop loss: ₹213',
        createdAt: parseDate('01/10/2025 | 05:46 pm'),
        exitDate: parseDate('06/10/2025 | 09:25 am'),
        exitTime: '09:25 am',
        profitEarned: '5.5% in 5 Days',
        returnsDays: 5,
        isMarkedForDeletion: true,
        category: 'swing' as const,
        riskLevel: 'medium' as const,
        createdBy: 'admin',
        userId: 'admin',
        durationText: '1-6'
      },
      {
        stockName: 'Jayaswal Neco Industries Ltd',
        stockSymbol: 'JAYNECOIND',
        stockExchange: 'NSE',
        recommendation: 'BUY' as const,
        entryPrice: 71.5,
        exitPrice: 75.8,
        currentPrice: 71.5,
        targetPrice: 80,
        stopLoss: 66,
        reason: 'Stock idea: 1-6. Stop loss: ₹66',
        createdAt: parseDate('03/10/2025 | 11:57 am'),
        exitDate: parseDate('07/10/2025 | 12:14 pm'),
        exitTime: '12:14 pm',
        profitEarned: '5.65% in 4 Days',
        returnsDays: 4,
        isMarkedForDeletion: true,
        category: 'swing' as const,
        riskLevel: 'medium' as const,
        createdBy: 'admin',
        userId: 'admin',
        durationText: '1-6'
      },
      {
        stockName: 'MTAR Technologies Ltd.',
        stockSymbol: 'MTARTECH',
        stockExchange: 'NSE',
        recommendation: 'BUY' as const,
        entryPrice: 935,
        exitPrice: 1975,
        currentPrice: 935,
        targetPrice: 2000,
        stopLoss: 1888,
        reason: 'Stock idea: 1-6. Stop loss: ₹1888',
        createdAt: parseDate('06/10/2025 | 09:15 am'),
        exitDate: parseDate('09/10/2025 | 10:20 am'),
        exitTime: '10:20 am',
        profitEarned: '2% in 3 Days',
        returnsDays: 3,
        isMarkedForDeletion: true,
        category: 'swing' as const,
        riskLevel: 'high' as const,
        createdBy: 'admin',
        userId: 'admin',
        durationText: '1-6'
      },
      {
        stockName: 'Automotive Stampings and Assemblies Limited',
        stockSymbol: 'ASAL',
        stockExchange: 'NSE',
        recommendation: 'BUY' as const,
        entryPrice: 590,
        exitPrice: 570,
        currentPrice: 590,
        targetPrice: 650,
        stopLoss: 570,
        reason: 'Stock idea: 1-6. Stop loss: ₹570',
        createdAt: parseDate('07/10/2025 | 12:14 pm'),
        exitDate: parseDate('09/10/2025 | 01:57 pm'),
        exitTime: '01:57 pm',
        profitEarned: '-3.7% in 2 Days',
        returnsDays: 2,
        isMarkedForDeletion: true,
        category: 'swing' as const,
        riskLevel: 'medium' as const,
        createdBy: 'admin',
        userId: 'admin',
        durationText: '1-6'
      },
      {
        stockName: 'Manaksia Coated Metals & Industries Ltd',
        stockSymbol: 'MANAKCOAT',
        stockExchange: 'NSE',
        recommendation: 'BUY' as const,
        entryPrice: 153,
        exitPrice: 166,
        currentPrice: 153,
        targetPrice: 170,
        stopLoss: 150,
        reason: 'Stock idea: 1-6. Stop loss: ₹150',
        createdAt: parseDate('13/10/2025 | 09:38 am'),
        exitDate: parseDate('13/10/2025 | 01:00 pm'),
        exitTime: '01:00 pm',
        profitEarned: '8.5% in 1 Day',
        returnsDays: 1,
        isMarkedForDeletion: true,
        category: 'swing' as const,
        riskLevel: 'medium' as const,
        createdBy: 'admin',
        userId: 'admin',
        durationText: '1-3'
      },
      {
        stockName: 'Kajaria Ceramics Ltd',
        stockSymbol: 'KAJARIACER',
        stockExchange: 'NSE',
        recommendation: 'BUY' as const,
        entryPrice: 1225,
        exitPrice: 1274.5,
        currentPrice: 1225,
        targetPrice: 1300,
        stopLoss: 1184,
        reason: 'Stock idea: 1-6. Stop loss: ₹1184',
        createdAt: parseDate('10/10/2025 | 10:37 am'),
        exitDate: parseDate('13/10/2025 | 01:00 pm'),
        exitTime: '01:00 pm',
        profitEarned: '4% in 3 Days',
        returnsDays: 3,
        isMarkedForDeletion: true,
        category: 'swing' as const,
        riskLevel: 'medium' as const,
        createdBy: 'admin',
        userId: 'admin',
        durationText: '1-6'
      },
      {
        stockName: 'Shree Pushkar Chemicals & Fertilisers Ltd',
        stockSymbol: 'SHREEPUSHK',
        stockExchange: 'NSE',
        recommendation: 'BUY' as const,
        entryPrice: 425,
        exitPrice: 400,
        currentPrice: 425,
        targetPrice: 480,
        stopLoss: 400,
        reason: 'Stock idea: 1-6. Stop loss: ₹400',
        createdAt: parseDate('10/10/2025 | 09:45 am'),
        exitDate: parseDate('14/10/2025 | 10:55 am'),
        exitTime: '10:55 am',
        profitEarned: '-5.5% in 3 Days',
        returnsDays: 3,
        isMarkedForDeletion: true,
        category: 'swing' as const,
        riskLevel: 'medium' as const,
        createdBy: 'admin',
        userId: 'admin',
        durationText: '1-6'
      },
      {
        stockName: 'Coastal Corporation Ltd',
        stockSymbol: 'COASTCORP',
        stockExchange: 'NSE',
        recommendation: 'BUY' as const,
        entryPrice: 43,
        exitPrice: 45.63,
        currentPrice: 43,
        targetPrice: 50,
        stopLoss: 42,
        reason: 'Stock idea: 1-6. Stop loss: ₹42',
        createdAt: parseDate('24/10/2025 | 09:55 am'),
        exitDate: parseDate('24/10/2025 | 12:25 pm'),
        exitTime: '12:25 pm',
        profitEarned: '6% in 1 Day',
        returnsDays: 1,
        isMarkedForDeletion: true,
        category: 'swing' as const,
        riskLevel: 'medium' as const,
        createdBy: 'admin',
        userId: 'admin',
        durationText: '1-3'
      },
      {
        stockName: 'V-MART Retail Ltd',
        stockSymbol: 'VMART',
        stockExchange: 'NSE',
        recommendation: 'BUY' as const,
        entryPrice: 870,
        exitPrice: 840,
        currentPrice: 870,
        targetPrice: 950,
        stopLoss: 840,
        reason: 'Stock idea: 1-6. Stop loss: ₹840',
        createdAt: parseDate('13/10/2025 | 11:36 am'),
        exitDate: parseDate('27/10/2025 | 12:30 pm'),
        exitTime: '12:30 pm',
        profitEarned: '-3.5% in 14 Days',
        returnsDays: 14,
        isMarkedForDeletion: true,
        category: 'swing' as const,
        riskLevel: 'medium' as const,
        createdBy: 'admin',
        userId: 'admin',
        durationText: '1-12'
      }
    ];

    // Convert to StockRecommendation format with Timestamps
    this.staticOctoberRecommendations = recommendations.map((rec, index) => {
      const createdAtTimestamp = Timestamp.fromDate(rec.createdAt);
      const exitDateTimestamp = rec.exitDate ? Timestamp.fromDate(rec.exitDate) : undefined;
      
      return {
        id: `static-oct-${index + 1}`,
        stockName: rec.stockName,
        stockSymbol: rec.stockSymbol,
        stockExchange: rec.stockExchange,
        recommendation: rec.recommendation,
        entryPrice: rec.entryPrice,
        currentPrice: rec.currentPrice,
        targetPrice: rec.targetPrice,
        stopLoss: rec.stopLoss,
        reason: rec.reason,
        createdAt: createdAtTimestamp,
        createdBy: rec.createdBy,
        userId: rec.userId,
        entryRangeMin: rec.entryPrice,
        entryRangeMax: rec.entryPrice,
        livePrice: rec.exitPrice || rec.currentPrice,
        riskLevel: rec.riskLevel,
        category: rec.category,
        adminName: rec.createdBy,
        totalReturns: rec.exitPrice && rec.entryPrice 
          ? ((rec.exitPrice - rec.entryPrice) / rec.entryPrice) * 100 
          : 0,
        returnsDays: rec.returnsDays,
        status: 'profit-booked' as const,
        tradeDetails: rec.reason,
        researchReportUrl: '',
        upsidePotential: rec.targetPrice && rec.entryPrice 
          ? ((rec.targetPrice - rec.entryPrice) / rec.entryPrice) * 100 
          : 0,
        durationText: rec.durationText,
        profitEarned: rec.profitEarned,
        isMarkedForDeletion: rec.isMarkedForDeletion,
        exitPrice: rec.exitPrice,
        exitDate: exitDateTimestamp,
        exitTimestamp: exitDateTimestamp,
        exitTime: rec.exitTime,
        actions: []
      } as StockRecommendation;
    });
  }

  /**
   * Get all stock recommendations from Firestore
   * Listens continuously for real-time updates
   * Merges with static October recommendations
   */
  getStockRecommendations(): Observable<StockRecommendation[]> {
    const recommendationsRef = collection(this.firestore, 'stockRecommendations');
    
    // Query to get recommendations ordered by creation date (newest first)
    // Note: If documents don't have createdAt, they won't appear in this query
    // Consider adding a composite index if you need to filter by other fields
    const q = query(
      recommendationsRef,
      orderBy('createdAt', 'desc')
    );

    return collectionData(q, { idField: 'id' }).pipe(
      map((recommendations: any[]) => {
        console.log('StockRecommendationsService: Received recommendations from Firestore:', recommendations.length);
        
        // Map and filter out any invalid documents
        const mappedRecommendations = recommendations.map(rec => {
          try {
            return this.mapFirestoreToStockRecommendation(rec);
          } catch (error) {
            console.error('StockRecommendationsService: Error mapping recommendation:', rec.id, error);
            // Return null to filter out later
            return null;
          }
        }).filter(rec => rec !== null) as StockRecommendation[];
        
        // Merge with static October recommendations
        const allRecommendations = [...mappedRecommendations, ...this.staticOctoberRecommendations];
        
        // Sort by createdAt (newest first)
        allRecommendations.sort((a, b) => {
          const dateA = a.createdAt.toDate().getTime();
          const dateB = b.createdAt.toDate().getTime();
          return dateB - dateA;
        });
        
        console.log('StockRecommendationsService: Successfully mapped recommendations:', mappedRecommendations.length);
        console.log('StockRecommendationsService: Total recommendations (including static):', allRecommendations.length);
        return allRecommendations;
      })
    );
  }

  /**
   * Get stock recommendations for a specific user
   */
  getStockRecommendationsForUser(userId: string): Observable<StockRecommendation[]> {
    const recommendationsRef = collection(this.firestore, 'stockRecommendations');
    
    const q = query(
      recommendationsRef,
      where('userId', '==', userId),
      orderBy('createdAt', 'desc')
    );

    return collectionData(q, { idField: 'id' }).pipe(
      map((recommendations: any[]) => {
        return recommendations.map(rec => this.mapFirestoreToStockRecommendation(rec));
      })
    );
  }

  /**
   * Get stock recommendations by admin/analyst
   */
  getStockRecommendationsByAdmin(adminId: string): Observable<StockRecommendation[]> {
    const recommendationsRef = collection(this.firestore, 'stockRecommendations');
    
    const q = query(
      recommendationsRef,
      where('createdBy', '==', adminId),
      orderBy('createdAt', 'desc')
    );

    return collectionData(q, { idField: 'id' }).pipe(
      map((recommendations: any[]) => {
        return recommendations.map(rec => this.mapFirestoreToStockRecommendation(rec));
      })
    );
  }

  /**
   * Map Firestore document to StockRecommendation interface
   */
  private mapFirestoreToStockRecommendation(firestoreDoc: any): StockRecommendation {
    // Validate and handle createdAt field - critical for displaying recommendations
    let createdAt: Timestamp;
    let createdDate: Date;
    let daysDiff: number;
    
    try {
      if (!firestoreDoc.createdAt) {
        console.warn('StockRecommendationsService: Document missing createdAt field:', firestoreDoc.id);
        // Use current date as fallback
        createdDate = new Date();
        createdAt = Timestamp.now();
        daysDiff = 0;
      } else {
        createdAt = firestoreDoc.createdAt as Timestamp;
        createdDate = createdAt.toDate();
        const now = new Date();
        daysDiff = Math.floor((now.getTime() - createdDate.getTime()) / (1000 * 60 * 60 * 24));
      }
    } catch (error) {
      console.error('StockRecommendationsService: Error processing createdAt for document:', firestoreDoc.id, error);
      // Use current date as fallback
      createdDate = new Date();
      createdAt = Timestamp.now();
      daysDiff = 0;
    }
    
    // Calculate returns if we have current and target prices
    const totalReturns = firestoreDoc.targetPrice && firestoreDoc.currentPrice 
      ? ((firestoreDoc.targetPrice - firestoreDoc.currentPrice) / firestoreDoc.currentPrice) * 100
      : 0;

    // Calculate upside potential
    const upsidePotential = firestoreDoc.targetPrice && firestoreDoc.currentPrice 
      ? ((firestoreDoc.targetPrice - firestoreDoc.currentPrice) / firestoreDoc.currentPrice) * 100
      : 0;

    // Determine risk level based on price difference (with validation)
    let riskLevel: 'low' | 'medium' | 'high' = 'medium';
    if (firestoreDoc.currentPrice && firestoreDoc.targetPrice && firestoreDoc.currentPrice > 0) {
      const priceDiff = Math.abs(firestoreDoc.targetPrice - firestoreDoc.currentPrice);
      riskLevel = priceDiff > firestoreDoc.currentPrice * 0.1 ? 'high' : 
                  priceDiff > firestoreDoc.currentPrice * 0.05 ? 'medium' : 'low';
    }

    // Determine category based on recommendation type and time
    // For wealth building, we want to show BUY recommendations as long-term investments
    const category = firestoreDoc.recommendation === 'BUY' ? 'long-term' : 
                    firestoreDoc.recommendation === 'SELL' ? 'intraday' : 'swing';

    // Determine status based on current vs target price
    let status: 'active' | 'target-hit' | 'stop-loss' | 'profit-booked' | 'expired' = 'active';
    if (firestoreDoc.recommendation === 'BUY' && firestoreDoc.livePrice && firestoreDoc.livePrice >= firestoreDoc.targetPrice) {
      status = 'target-hit';
    } else if (firestoreDoc.recommendation === 'SELL' && firestoreDoc.livePrice && firestoreDoc.livePrice <= firestoreDoc.targetPrice) {
      status = 'target-hit';
    }

    const rawStopLoss = firestoreDoc.stopLoss ?? firestoreDoc.stoploss ?? null;
    const normalisedStopLoss = typeof rawStopLoss === 'string'
      ? parseFloat(rawStopLoss.replace(/,/g, ''))
      : rawStopLoss;

    return {
      id: firestoreDoc.id,
      stockName: firestoreDoc.stockName || 'Unknown Stock',
      stockSymbol: firestoreDoc.stockSymbol || 'UNKNOWN',
      stockExchange: firestoreDoc.stockExchange || 'NSE',
      recommendation: firestoreDoc.recommendation || 'HOLD',
      currentPrice: firestoreDoc.currentPrice || 0,
      targetPrice: firestoreDoc.targetPrice || 0,
      reason: firestoreDoc.reason || 'No reason provided',
      createdAt: createdAt,
      createdBy: firestoreDoc.createdBy || 'Unknown',
      userId: firestoreDoc.userId || 'unknown',
      // New fields from Firestore
      entryPrice: firestoreDoc.entryPrice || firestoreDoc.currentPrice,
      entryRangeMax: firestoreDoc.entryRangeMax || firestoreDoc.currentPrice,
      entryRangeMin: firestoreDoc.entryRangeMin || firestoreDoc.currentPrice,
      // Additional fields for UI compatibility
      livePrice: firestoreDoc.livePrice || firestoreDoc.currentPrice,
      stopLoss: typeof normalisedStopLoss === 'number' && !isNaN(normalisedStopLoss)
        ? normalisedStopLoss
        : undefined,
      riskLevel: riskLevel,
      category: category,
      adminName: firestoreDoc.createdBy || 'Unknown Analyst',
      totalReturns: totalReturns,
      returnsDays: daysDiff,
      status: status,
      tradeDetails: firestoreDoc.reason || 'No additional trade details available.',
      researchReportUrl: firestoreDoc.researchReportUrl || 'https://firebasestorage.googleapis.com/v0/b/travestingmoney-5d9f9.appspot.com/o/research%2Fsample_analysis.pdf?alt=media',
      upsidePotential: upsidePotential,
      durationText: firestoreDoc.durationText || 'Unknown',
      profitEarned: firestoreDoc.profitEarned,
      isMarkedForDeletion: firestoreDoc.isMarkedForDeletion || false,
      actions: Array.isArray(firestoreDoc.actions) && firestoreDoc.actions.length > 0
        ? firestoreDoc.actions.map((action: any) => ({
            id: action.id || '',
            type: action.type || 'AVERAGING',
            date: action.date || '',
            entryPrice: action.entryPrice || 0,
            entryRangeMin: action.entryRangeMin || 0,
            entryRangeMax: action.entryRangeMax || 0,
            note: action.note || ''
          }))
        : undefined
    };
  }

  /**
   * Get recent stock recommendations (last 30 days)
   */
  getRecentStockRecommendations(): Observable<StockRecommendation[]> {
    const recommendationsRef = collection(this.firestore, 'stockRecommendations');
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    const q = query(
      recommendationsRef,
      where('createdAt', '>=', Timestamp.fromDate(thirtyDaysAgo)),
      orderBy('createdAt', 'desc')
    );

    return collectionData(q, { idField: 'id' }).pipe(
      map((recommendations: any[]) => {
        return recommendations.map(rec => this.mapFirestoreToStockRecommendation(rec));
      })
    );
  }

  /**
   * Get past stock recommendations (older than today OR marked for deletion)
   * Includes static October recommendations
   */
  getPastStockRecommendations(): Observable<StockRecommendation[]> {
    const recommendationsRef = collection(this.firestore, 'stockRecommendations');
    
    // Get the start of today (midnight)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    // Get all recommendations (we'll filter in the pipe)
    const q = query(
      recommendationsRef,
      orderBy('createdAt', 'desc')
    );

    return collectionData(q, { idField: 'id' }).pipe(
      map((recommendations: any[]) => {
        const mappedRecommendations = recommendations.map(rec => this.mapFirestoreToStockRecommendation(rec));
        
        // Merge with static October recommendations
        const allRecommendations = [...mappedRecommendations, ...this.staticOctoberRecommendations];
        
        // Filter to show:
        // 1. Stocks marked for deletion (isMarkedForDeletion === true)
        // 2. Stocks older than today (createdAt < today)
        const filtered = allRecommendations.filter(rec => {
          const isDeleted = rec.isMarkedForDeletion === true;
          const isOld = rec.createdAt && rec.createdAt.toDate() < today;
          
          return isDeleted || isOld;
        });
        
        // Sort by createdAt (newest first)
        filtered.sort((a, b) => {
          const dateA = a.createdAt.toDate().getTime();
          const dateB = b.createdAt.toDate().getTime();
          return dateB - dateA;
        });
        
        return filtered;
      })
    );
  }

  /**
   * Add a stock recommendation to Firestore
   */
  async addStockRecommendation(recommendationData: {
    stockName: string;
    stockSymbol: string;
    stockExchange?: string;
    recommendation: 'BUY' | 'SELL' | 'HOLD';
    entryPrice: number;
    exitPrice?: number;
    currentPrice: number;
    targetPrice: number;
    stopLoss?: number;
    reason: string;
    createdAt: Date;
    exitDate?: Date;
    exitTime?: string;
    profitEarned?: string;
    returnsDays?: number;
    createdBy?: string;
    userId?: string;
    durationText?: string;
    category?: 'swing' | 'intraday' | 'long-term';
    riskLevel?: 'low' | 'medium' | 'high';
    isMarkedForDeletion?: boolean;
  }): Promise<string> {
    try {
      const recommendationsRef = collection(this.firestore, 'stockRecommendations');
      
      // Calculate returns percentage
      const returnsPercentage = recommendationData.exitPrice && recommendationData.entryPrice
        ? ((recommendationData.exitPrice - recommendationData.entryPrice) / recommendationData.entryPrice) * 100
        : 0;

      // Prepare the document data
      const docData: any = {
        stockName: recommendationData.stockName,
        stockSymbol: recommendationData.stockSymbol,
        stockExchange: recommendationData.stockExchange || 'NSE',
        recommendation: recommendationData.recommendation,
        entryPrice: recommendationData.entryPrice,
        currentPrice: recommendationData.currentPrice,
        targetPrice: recommendationData.targetPrice,
        stopLoss: recommendationData.stopLoss,
        stoploss: recommendationData.stopLoss, // Also add as stoploss for compatibility
        reason: recommendationData.reason,
        createdAt: Timestamp.fromDate(recommendationData.createdAt),
        createdBy: recommendationData.createdBy || 'admin',
        userId: recommendationData.userId || 'admin',
        durationText: recommendationData.durationText || this.calculateDurationText(recommendationData.returnsDays || 0),
        category: recommendationData.category || 'swing',
        riskLevel: recommendationData.riskLevel || 'medium',
        isMarkedForDeletion: recommendationData.isMarkedForDeletion || false,
        profitEarned: recommendationData.profitEarned || '',
        returnsDays: recommendationData.returnsDays || 0
      };

      // Add exit details if provided
      if (recommendationData.exitPrice) {
        docData.exitPrice = recommendationData.exitPrice;
      }
      if (recommendationData.exitDate) {
        docData.exitDate = Timestamp.fromDate(recommendationData.exitDate);
        docData.exitTimestamp = Timestamp.fromDate(recommendationData.exitDate);
      }
      if (recommendationData.exitTime) {
        docData.exitTime = recommendationData.exitTime;
      }

      // Add the document
      const docRef = await addDoc(recommendationsRef, docData);
      console.log('Stock recommendation added with ID:', docRef.id);
      return docRef.id;
    } catch (error) {
      console.error('Error adding stock recommendation:', error);
      throw error;
    }
  }

  /**
   * Calculate duration text based on days
   */
  private calculateDurationText(days: number): string {
    if (days <= 3) return '1-3';
    if (days <= 6) return '1-6';
    if (days <= 12) return '1-12';
    return '1-12';
  }

  /**
   * Batch add multiple stock recommendations
   */
  async addBatchStockRecommendations(recommendations: Array<{
    stockName: string;
    stockSymbol: string;
    stockExchange?: string;
    recommendation: 'BUY' | 'SELL' | 'HOLD';
    entryPrice: number;
    exitPrice?: number;
    currentPrice: number;
    targetPrice: number;
    stopLoss?: number;
    reason: string;
    createdAt: Date;
    exitDate?: Date;
    exitTime?: string;
    profitEarned?: string;
    returnsDays?: number;
    createdBy?: string;
    userId?: string;
    durationText?: string;
    category?: 'swing' | 'intraday' | 'long-term';
    riskLevel?: 'low' | 'medium' | 'high';
    isMarkedForDeletion?: boolean;
  }>): Promise<string[]> {
    const ids: string[] = [];
    for (const rec of recommendations) {
      try {
        const id = await this.addStockRecommendation(rec);
        ids.push(id);
        // Add a small delay to avoid rate limiting
        await new Promise(resolve => setTimeout(resolve, 100));
      } catch (error) {
        console.error('Error adding recommendation:', rec.stockName, error);
      }
    }
    return ids;
  }
}
