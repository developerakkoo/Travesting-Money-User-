import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

import { WealthBuilderPage } from './wealth-builder.page';

const routes: Routes = [
  {
    path: '',
    component: WealthBuilderPage
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class WealthBuilderPageRoutingModule {}
