import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { WealthBuilderPageRoutingModule } from './wealth-builder-routing.module';

import { WealthBuilderPage } from './wealth-builder.page';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    WealthBuilderPageRoutingModule
  ],
  declarations: [WealthBuilderPage]
})
export class WealthBuilderPageModule {}
