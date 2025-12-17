import { Component, OnInit } from '@angular/core';
import { StockRecommendationsService } from '../services/stock-recommendations.service';
import { ToastController } from '@ionic/angular';

@Component({
  selector: 'app-add-october-recommendations',
  templateUrl: './add-october-recommendations.page.html',
  styleUrls: ['./add-october-recommendations.page.scss'],
  standalone: false
})
export class AddOctoberRecommendationsPage implements OnInit {
  isAdding = false;
  addedCount = 0;
  errorCount = 0;

  constructor(
    private stockRecommendationsService: StockRecommendationsService,
    private toastController: ToastController
  ) { }

  ngOnInit() {
  }

  async addOctoberRecommendations() {
    this.isAdding = true;
    this.addedCount = 0;
    this.errorCount = 0;

    // Parse dates from the provided format (DD/MM/YYYY | HH:MM am/pm)
    const parseDate = (dateTimeStr: string): Date => {
      // Format: "01/10/2025 | 05:46 pm" -> Date object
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
        targetPrice: 250, // Estimated
        stopLoss: 213,
        reason: 'Stock idea: 1-6. Stop loss: ₹213',
        createdAt: parseDate('01/10/2025 | 05:46 pm'),
        exitDate: parseDate('06/10/2025 | 09:25 am'),
        exitTime: '09:25 am',
        profitEarned: '5.5% in 5 Days',
        returnsDays: 5,
        isMarkedForDeletion: true,
        category: 'swing' as const,
        riskLevel: 'medium' as const
      },
      {
        stockName: 'Jayaswal Neco Industries Ltd',
        stockSymbol: 'JAYNECOIND',
        stockExchange: 'NSE',
        recommendation: 'BUY' as const,
        entryPrice: 71.5,
        exitPrice: 75.8,
        currentPrice: 71.5,
        targetPrice: 80, // Estimated
        stopLoss: 66,
        reason: 'Stock idea: 1-6. Stop loss: ₹66',
        createdAt: parseDate('03/10/2025 | 11:57 am'),
        exitDate: parseDate('07/10/2025 | 12:14 pm'),
        exitTime: '12:14 pm',
        profitEarned: '5.65% in 4 Days',
        returnsDays: 4,
        isMarkedForDeletion: true,
        category: 'swing' as const,
        riskLevel: 'medium' as const
      },
      {
        stockName: 'MTAR Technologies Ltd.',
        stockSymbol: 'MTARTECH',
        stockExchange: 'NSE',
        recommendation: 'BUY' as const,
        entryPrice: 935,
        exitPrice: 1975,
        currentPrice: 935,
        targetPrice: 2000, // Estimated
        stopLoss: 1888,
        reason: 'Stock idea: 1-6. Stop loss: ₹1888',
        createdAt: parseDate('06/10/2025 | 09:15 am'),
        exitDate: parseDate('09/10/2025 | 10:20 am'),
        exitTime: '10:20 am',
        profitEarned: '2% in 3 Days',
        returnsDays: 3,
        isMarkedForDeletion: true,
        category: 'swing' as const,
        riskLevel: 'high' as const
      },
      {
        stockName: 'Automotive Stampings and Assemblies Limited',
        stockSymbol: 'ASAL',
        stockExchange: 'NSE',
        recommendation: 'BUY' as const,
        entryPrice: 590,
        exitPrice: 570,
        currentPrice: 590,
        targetPrice: 650, // Estimated
        stopLoss: 570,
        reason: 'Stock idea: 1-6. Stop loss: ₹570',
        createdAt: parseDate('07/10/2025 | 12:14 pm'),
        exitDate: parseDate('09/10/2025 | 01:57 pm'),
        exitTime: '01:57 pm',
        profitEarned: '-3.7% in 2 Days',
        returnsDays: 2,
        isMarkedForDeletion: true,
        category: 'swing' as const,
        riskLevel: 'medium' as const
      },
      {
        stockName: 'Manaksia Coated Metals & Industries Ltd',
        stockSymbol: 'MANAKCOAT',
        stockExchange: 'NSE',
        recommendation: 'BUY' as const,
        entryPrice: 153,
        exitPrice: 166,
        currentPrice: 153,
        targetPrice: 170, // Estimated
        stopLoss: 150,
        reason: 'Stock idea: 1-6. Stop loss: ₹150',
        createdAt: parseDate('13/10/2025 | 09:38 am'),
        exitDate: parseDate('13/10/2025 | 01:00 pm'),
        exitTime: '01:00 pm',
        profitEarned: '8.5% in 1 Day',
        returnsDays: 1,
        isMarkedForDeletion: true,
        category: 'swing' as const,
        riskLevel: 'medium' as const
      },
      {
        stockName: 'Kajaria Ceramics Ltd',
        stockSymbol: 'KAJARIACER',
        stockExchange: 'NSE',
        recommendation: 'BUY' as const,
        entryPrice: 1225,
        exitPrice: 1274.5,
        currentPrice: 1225,
        targetPrice: 1300, // Estimated
        stopLoss: 1184,
        reason: 'Stock idea: 1-6. Stop loss: ₹1184',
        createdAt: parseDate('10/10/2025 | 10:37 am'),
        exitDate: parseDate('13/10/2025 | 01:00 pm'),
        exitTime: '01:00 pm',
        profitEarned: '4% in 3 Days',
        returnsDays: 3,
        isMarkedForDeletion: true,
        category: 'swing' as const,
        riskLevel: 'medium' as const
      },
      {
        stockName: 'Shree Pushkar Chemicals & Fertilisers Ltd',
        stockSymbol: 'SHREEPUSHK',
        stockExchange: 'NSE',
        recommendation: 'BUY' as const,
        entryPrice: 425,
        exitPrice: 400,
        currentPrice: 425,
        targetPrice: 480, // Estimated
        stopLoss: 400,
        reason: 'Stock idea: 1-6. Stop loss: ₹400',
        createdAt: parseDate('10/10/2025 | 09:45 am'),
        exitDate: parseDate('14/10/2025 | 10:55 am'),
        exitTime: '10:55 am',
        profitEarned: '-5.5% in 3 Days',
        returnsDays: 3,
        isMarkedForDeletion: true,
        category: 'swing' as const,
        riskLevel: 'medium' as const
      },
      {
        stockName: 'Coastal Corporation Ltd',
        stockSymbol: 'COASTCORP',
        stockExchange: 'NSE',
        recommendation: 'BUY' as const,
        entryPrice: 43,
        exitPrice: 45.63,
        currentPrice: 43,
        targetPrice: 50, // Estimated
        stopLoss: 42,
        reason: 'Stock idea: 1-6. Stop loss: ₹42',
        createdAt: parseDate('24/10/2025 | 09:55 am'),
        exitDate: parseDate('24/10/2025 | 12:25 pm'),
        exitTime: '12:25 pm',
        profitEarned: '6% in 1 Day',
        returnsDays: 1,
        isMarkedForDeletion: true,
        category: 'swing' as const,
        riskLevel: 'medium' as const
      },
      {
        stockName: 'V-MART Retail Ltd',
        stockSymbol: 'VMART',
        stockExchange: 'NSE',
        recommendation: 'BUY' as const,
        entryPrice: 870,
        exitPrice: 840,
        currentPrice: 870,
        targetPrice: 950, // Estimated
        stopLoss: 840,
        reason: 'Stock idea: 1-6. Stop loss: ₹840',
        createdAt: parseDate('13/10/2025 | 11:36 am'),
        exitDate: parseDate('27/10/2025 | 12:30 pm'),
        exitTime: '12:30 pm',
        profitEarned: '-3.5% in 14 Days',
        returnsDays: 14,
        isMarkedForDeletion: true,
        category: 'swing' as const,
        riskLevel: 'medium' as const
      }
    ];

    try {
      const ids = await this.stockRecommendationsService.addBatchStockRecommendations(recommendations);
      this.addedCount = ids.length;
      this.showToast(`Successfully added ${ids.length} October stock recommendations!`, 'success');
    } catch (error) {
      console.error('Error adding recommendations:', error);
      this.errorCount = recommendations.length - this.addedCount;
      this.showToast(`Error adding recommendations. Added: ${this.addedCount}, Failed: ${this.errorCount}`, 'error');
    } finally {
      this.isAdding = false;
    }
  }

  private async showToast(message: string, color: 'success' | 'error' | 'info') {
    const toast = await this.toastController.create({
      message: message,
      duration: 3000,
      position: 'top',
      color: color === 'success' ? 'success' : color === 'error' ? 'danger' : 'primary'
    });
    toast.present();
  }
}

