import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

import { SwingTradePage } from './swing-trade.page';

const routes: Routes = [
  {
    path: '',
    component: SwingTradePage
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class SwingTradePageRoutingModule {}
