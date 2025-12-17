import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SwingTradePage } from './swing-trade.page';

describe('SwingTradePage', () => {
  let component: SwingTradePage;
  let fixture: ComponentFixture<SwingTradePage>;

  beforeEach(() => {
    fixture = TestBed.createComponent(SwingTradePage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
