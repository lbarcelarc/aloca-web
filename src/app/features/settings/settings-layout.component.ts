import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';

/**
 * Casca de Ajustes: perfil e os três cadastros de apoio.
 *
 * Os cadastros vieram para cá na reorganização do menu porque ninguém abre o
 * app para gerenciar corretora — o caminho normal é a criação inline dentro
 * do formulário de operação e do de renda fixa, que continua existindo. Aqui
 * é onde se vem corrigir um nome errado ou conferir o que já existe, e isso
 * acontece poucas vezes por ano.
 */
@Component({
  selector: 'app-settings-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ColdStartNoticeComponent],
  templateUrl: './settings-layout.component.html',
  styleUrl: './settings-layout.component.scss',
})
export class SettingsLayoutComponent {}
