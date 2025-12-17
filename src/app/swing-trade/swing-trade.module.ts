import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { SwingTradePageRoutingModule } from './swing-trade-routing.module';

import { SwingTradePage } from './swing-trade.page';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    SwingTradePageRoutingModule
  ],
  declarations: [SwingTradePage]
})
export class SwingTradePageModule {}
