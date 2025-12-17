import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';
import { map, catchError, retry } from 'rxjs/operators';
import { environment } from '../../environments/environment';

export interface StockPrice {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  volume?: number;
  marketCap?: number;
  lastUpdated: Date;
}

export interface StockPriceResponse {
  success: boolean;
  data: StockPrice[];
  error?: string;
}

@Injectable({
  providedIn: 'root'
})
export class StockPriceService {
  private readonly API_BASE_URL = 'https://api.example.com'; // Replace with actual stock API
  private readonly CACHE_DURATION = 5 * 60 * 1000; // 5 minutes cache
  private priceCache = new Map<string, { data: StockPrice; timestamp: number }>();

  constructor(private http: HttpClient) {}

  /**
   * Get live stock price for a single symbol
   */
  getStockPrice(symbol: string): Observable<StockPrice> {
    // Check cache first
    const cached = this.getCachedPrice(symbol);
    if (cached) {
      return of(cached);
    }

    // For demo purposes, return mock data
    // In production, replace with actual API call
    return this.getMockStockPrice(symbol).pipe(
      map(price => {
        this.setCachedPrice(symbol, price);
        return price;
      }),
      catchError(error => {
        console.error('Error fetching stock price:', error);
        return throwError(() => error);
      })
    );
  }

  /**
   * Get live stock prices for multiple symbols
   */
  getStockPrices(symbols: string[]): Observable<StockPrice[]> {
    const requests = symbols.map(symbol => this.getStockPrice(symbol));
    
    return new Observable(observer => {
      const results: StockPrice[] = [];
      let completed = 0;

      requests.forEach((request, index) => {
        request.subscribe({
          next: (price) => {
            results[index] = price;
            completed++;
            if (completed === symbols.length) {
              observer.next(results);
              observer.complete();
            }
          },
          error: (error) => {
            console.error(`Error fetching price for ${symbols[index]}:`, error);
            completed++;
            if (completed === symbols.length) {
              observer.next(results);
              observer.complete();
            }
          }
        });
      });
    });
  }

  /**
   * Get mock stock price data for demonstration
   * In production, replace with actual API integration
   */
  private getMockStockPrice(symbol: string): Observable<StockPrice> {
    const mockPrices: { [key: string]: StockPrice } = {
      'RELIANCE': {
        symbol: 'RELIANCE',
        name: 'Reliance Industries Ltd',
        price: 2520.75,
        change: 15.25,
        changePercent: 0.61,
        volume: 1234567,
        marketCap: 17000000000000,
        lastUpdated: new Date()
      },
      'HDFCBANK': {
        symbol: 'HDFCBANK',
        name: 'HDFC Bank Ltd',
        price: 1620.30,
        change: -8.45,
        changePercent: -0.52,
        volume: 987654,
        marketCap: 12000000000000,
        lastUpdated: new Date()
      },
      'TCS': {
        symbol: 'TCS',
        name: 'Tata Consultancy Services Ltd',
        price: 3980.25,
        change: 45.50,
        changePercent: 1.16,
        volume: 456789,
        marketCap: 14500000000000,
        lastUpdated: new Date()
      },
      'INFY': {
        symbol: 'INFY',
        name: 'Infosys Ltd',
        price: 1850.60,
        change: 12.30,
        changePercent: 0.67,
        volume: 789012,
        marketCap: 7600000000000,
        lastUpdated: new Date()
      },
      'WIPRO': {
        symbol: 'WIPRO',
        name: 'Wipro Ltd',
        price: 425.80,
        change: -3.20,
        changePercent: -0.75,
        volume: 345678,
        marketCap: 2400000000000,
        lastUpdated: new Date()
      }
    };

    const stockPrice = mockPrices[symbol.toUpperCase()];
    if (stockPrice) {
      // Add some randomness to simulate live price changes
      const randomChange = (Math.random() - 0.5) * 10; // ±5 price change
      stockPrice.price += randomChange;
      stockPrice.change += randomChange;
      stockPrice.changePercent = (stockPrice.change / (stockPrice.price - stockPrice.change)) * 100;
      stockPrice.lastUpdated = new Date();

      return of(stockPrice);
    }

    return throwError(() => new Error(`Stock symbol ${symbol} not found`));
  }

  /**
   * Get cached price if available and not expired
   */
  private getCachedPrice(symbol: string): StockPrice | null {
    const cached = this.priceCache.get(symbol.toUpperCase());
    if (cached && (Date.now() - cached.timestamp) < this.CACHE_DURATION) {
      return cached.data;
    }
    return null;
  }

  /**
   * Cache stock price data
   */
  private setCachedPrice(symbol: string, price: StockPrice): void {
    this.priceCache.set(symbol.toUpperCase(), {
      data: price,
      timestamp: Date.now()
    });
  }

  /**
   * Clear price cache
   */
  clearCache(): void {
    this.priceCache.clear();
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): { size: number; keys: string[] } {
    return {
      size: this.priceCache.size,
      keys: Array.from(this.priceCache.keys())
    };
  }

  /**
   * Real API integration example (commented out for demo)
   * Uncomment and configure when integrating with actual stock API
   */
  /*
  private getRealStockPrice(symbol: string): Observable<StockPrice> {
    const url = `${this.API_BASE_URL}/stock/${symbol}/price`;
    
    return this.http.get<StockPriceResponse>(url).pipe(
      retry(2),
      map(response => {
        if (response.success && response.data.length > 0) {
          return response.data[0];
        }
        throw new Error(response.error || 'Failed to fetch stock price');
      }),
      catchError(error => {
        console.error('API Error:', error);
        return throwError(() => error);
      })
    );
  }
  */
}
