import { NgModule } from '@angular/core';
import { PreloadAllModules, RouterModule, Routes } from '@angular/router';
import { AuthGuard } from './guards/auth.guard';

const routes: Routes = [
  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full'
  },
  {
    path: 'folder/:id',
    loadChildren: () => import('./folder/folder.module').then( m => m.FolderPageModule),
    canActivate: [AuthGuard]
  },
  {
    path: 'login',
    loadChildren: () => import('./login/login.module').then( m => m.LoginPageModule)
  },
  {
    path: 'services',
    loadChildren: () => import('./services/services.module').then( m => m.ServicesPageModule),
    canActivate: [AuthGuard]
  },
  {
    path: 'profile',
    loadChildren: () => import('./profile/profile.module').then( m => m.ProfilePageModule),
    canActivate: [AuthGuard]
  },
  {
    path: 'dash',
    loadChildren: () => import('./dash/dash.module').then( m => m.DashPageModule),
    canActivate: [AuthGuard]
  },
  {
    path: 'terms',
    loadChildren: () => import('./terms/terms.module').then( m => m.TermsPageModule)
  },
  {
    path: 'wealth-builder',
    loadChildren: () => import('./wealth-builder/wealth-builder.module').then( m => m.WealthBuilderPageModule),
    canActivate: [AuthGuard]
  },
  {
    path: 'swing-trade',
    loadChildren: () => import('./swing-trade/swing-trade.module').then( m => m.SwingTradePageModule),
    canActivate: [AuthGuard]
  },
  {
    path: 'travesting-exclusive',
    loadChildren: () => import('./travesting-exclusive/travesting-exclusive.module').then( m => m.TravestingExclusivePageModule),
    canActivate: [AuthGuard]
  },
  {
    path: 'past-history',
    loadChildren: () => import('./past-history/past-history.module').then( m => m.PastHistoryPageModule),
    canActivate: [AuthGuard]
  },
  {
    path: 'test-pdf',
    loadChildren: () => import('./test-pdf/test-pdf.module').then( m => m.TestPdfPageModule)
  }
];

@NgModule({
  imports: [
    RouterModule.forRoot(routes, { preloadingStrategy: PreloadAllModules })
  ],
  exports: [RouterModule]
})
export class AppRoutingModule {}
