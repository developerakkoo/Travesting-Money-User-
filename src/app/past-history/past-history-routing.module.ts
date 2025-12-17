import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

import { PastHistoryPage } from './past-history.page';

const routes: Routes = [
  {
    path: '',
    component: PastHistoryPage
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class PastHistoryPageRoutingModule {}
