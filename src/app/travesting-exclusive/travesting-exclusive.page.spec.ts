import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TravestingExclusivePage } from './travesting-exclusive.page';

describe('TravestingExclusivePage', () => {
  let component: TravestingExclusivePage;
  let fixture: ComponentFixture<TravestingExclusivePage>;

  beforeEach(() => {
    fixture = TestBed.createComponent(TravestingExclusivePage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
