import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { TravestingExclusivePageRoutingModule } from './travesting-exclusive-routing.module';

import { TravestingExclusivePage } from './travesting-exclusive.page';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    TravestingExclusivePageRoutingModule
  ],
  declarations: [TravestingExclusivePage]
})
export class TravestingExclusivePageModule {}
