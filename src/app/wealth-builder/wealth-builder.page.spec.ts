import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WealthBuilderPage } from './wealth-builder.page';

describe('WealthBuilderPage', () => {
  let component: WealthBuilderPage;
  let fixture: ComponentFixture<WealthBuilderPage>;

  beforeEach(() => {
    fixture = TestBed.createComponent(WealthBuilderPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
