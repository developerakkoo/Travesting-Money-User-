import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';
import { AddOctoberRecommendationsPage } from './add-october-recommendations.page';

const routes: Routes = [
  {
    path: '',
    component: AddOctoberRecommendationsPage
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class AddOctoberRecommendationsPageRoutingModule {}

