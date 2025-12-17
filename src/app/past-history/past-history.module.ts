import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { PastHistoryPageRoutingModule } from './past-history-routing.module';

import { PastHistoryPage } from './past-history.page';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    PastHistoryPageRoutingModule
  ],
  declarations: [PastHistoryPage]
})
export class PastHistoryPageModule {}
