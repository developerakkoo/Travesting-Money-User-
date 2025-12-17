import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { AlertController, MenuController } from '@ionic/angular';
@Component({
  selector: 'app-terms',
  templateUrl: './terms.page.html',
  styleUrls: ['./terms.page.scss'],
  standalone: false,
})
export class TermsPage implements OnInit {

  tab: 'terms' | 'disclosure' | 'investor' = 'terms';
accepted = false;


ra = {
tradeName: 'Omkar Sunil Kadam — Proprietor of Travestingmoney',
registrationNo: 'INH000014836',
registrationDate: 'Feb 09, 2024',
bseEnlistmentNo: '6037',
address: '319 4 Karanje Peth, Komath Chauk, Satara, Maharashtra, 415002',
phone: '7774043746',
email: 'oskadamofficial@gmail.com',
contactName: 'Omkar Sunil Kadam'
} as const;


constructor(
  private alertCtrl: AlertController,
  private menuController: MenuController,
  private http: HttpClient,
  private sanitizer: DomSanitizer
) {}


htmlTerms: SafeHtml | null = null;

ngOnInit() {
  this.menuController.enable(false);
  this.loadTermsFromMarkdown();
}

private loadTermsFromMarkdown() {
  const path = 'assets/TERMS AND CONDITIONS OF RESEARCH ANALYST SERVICES- Individuals Modified  (1).md';
  this.http.get(path, { responseType: 'text' }).subscribe({
    next: (md: string) => {
      const html = this.basicMarkdownToHtml(md);
      this.htmlTerms = this.sanitizer.bypassSecurityTrustHtml(html);
    },
    error: () => {
      this.htmlTerms = this.sanitizer.bypassSecurityTrustHtml('<p>Unable to load terms document.</p>');
    }
  });
}

// Minimal markdown to HTML for headings, bold, italics, links, lists and paragraphs
private basicMarkdownToHtml(md: string): string {
  let html = md;
  html = html.replace(/^###\s+(.*)$/gm, '<h3>$1</h3>');
  html = html.replace(/^##\s+(.*)$/gm, '<h2>$1</h2>');
  html = html.replace(/^#\s+(.*)$/gm, '<h1>$1</h1>');
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
  html = html.replace(/\[(.*?)\]\((.*?)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  // Lists
  html = html.replace(/^\s*[-*]\s+(.*)$/gm, '<li>$1</li>');
  html = html.replace(/(<li>[^]*?<\/li>)(?!\s*<li>)/gms, '<ul>$1</ul>');
  // Paragraphs: wrap standalone lines that are not tags
  html = html.replace(/^(?!<h\d|<ul>|<li>|<\/li>|<\/ul>|<p>|<\/p>|<blockquote>|<img|<a )(.*\S.*)$/gm, '<p>$1</p>');
  return html;
}



onAccept() {
this.presentAccepted();
}


async presentAccepted() {
const a = await this.alertCtrl.create({
header: 'Accepted',
message: 'Thank you. Your acceptance has been recorded.',
buttons: ['OK']
});
await a.present();
}


print() {
window.print();
}

}
