import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

import { TravestingExclusivePage } from './travesting-exclusive.page';

const routes: Routes = [
  {
    path: '',
    component: TravestingExclusivePage
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class TravestingExclusivePageRoutingModule {}
