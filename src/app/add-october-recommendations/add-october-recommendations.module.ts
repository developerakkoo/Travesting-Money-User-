import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { AddOctoberRecommendationsPageRoutingModule } from './add-october-recommendations-routing.module';
import { AddOctoberRecommendationsPage } from './add-october-recommendations.page';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    AddOctoberRecommendationsPageRoutingModule
  ],
  declarations: [AddOctoberRecommendationsPage]
})
export class AddOctoberRecommendationsPageModule {}

