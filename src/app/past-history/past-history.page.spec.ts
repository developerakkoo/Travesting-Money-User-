import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PastHistoryPage } from './past-history.page';

describe('PastHistoryPage', () => {
  let component: PastHistoryPage;
  let fixture: ComponentFixture<PastHistoryPage>;

  beforeEach(() => {
    fixture = TestBed.createComponent(PastHistoryPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
