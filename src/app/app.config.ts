import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
  inject,
  isDevMode,
} from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { ApiWarmupService } from './core/services/api-warmup.service';
import { AuthService } from './core/services/auth.service';
import { ThemeService } from './core/services/theme.service';
import { refreshOnWriteInterceptor } from './core/interceptors/refresh-on-write.interceptor';
import { requestStatusInterceptor } from './core/interceptors/request-status.interceptor';
import { routes } from './app.routes';
import { provideServiceWorker } from '@angular/service-worker';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes, withComponentInputBinding()),
    /**
     * Ordem importa. O contador de requisições envolve a chamada inteira,
     * inclusive a retentativa disparada pelo interceptor de auth — por isso
     * vem primeiro.
     *
     * A recarga depois de escrever vem DEPOIS do auth: assim ela vê a
     * resposta da requisição que de fato deu certo, e não a primeira, que
     * pode ter tomado 401 e sido refeita com o token novo.
     */
    provideHttpClient(
      withInterceptors([requestStatusInterceptor, authInterceptor, refreshOnWriteInterceptor]),
    ),
    // Instancia o AuthService antes da primeira navegação: é ele quem hidrata
    // o AuthState a partir do localStorage. Sem isso, um F5 direto numa rota
    // protegida faz o guard rodar com o estado ainda vazio e expulsar para o
    // login mesmo com sessão válida.
    provideAppInitializer(() => void inject(AuthService)),

    /**
     * Acorda a API na partida, em paralelo com a tela de login.
     *
     * O cron que impede a hibernação só roda das 07:00 às 23:00; fora disso a
     * primeira chamada da sessão paga os ~50s do free tier do Render. Sem
     * isto, esses 50s começam a correr DEPOIS do login, com a pessoa olhando
     * para um spinner; com isto, correm enquanto ela digita. Ver
     * `ApiWarmupService` — é `fetch` cru para não acionar a faixa de cold
     * start sem que ninguém esteja esperando.
     */
    provideAppInitializer(() => void inject(ApiWarmupService)),

    /**
     * O tema também é instanciado na partida, e não só pela casca.
     *
     * O `ThemeService` só era construído quando o cabeçalho aparecia — ou
     * seja, dentro das rotas autenticadas. Nas telas de entrada, que ficam
     * FORA da casca, o `data-theme` nunca era escrito e quem tinha escolhido
     * claro via a tela de login no escuro se o sistema estivesse no escuro.
     * A escolha explícita precisa valer no app inteiro, inclusive antes de
     * existir sessão.
     */
    provideAppInitializer(() => void inject(ThemeService)),

    /**
     * Service worker só no build de produção — em desenvolvimento ele
     * serviria arquivo velho e faria parecer que a mudança não subiu.
     *
     * O QUE ELE NÃO FAZ, de propósito: nenhum `dataGroup`. A casca do app é
     * cacheada; resposta de API, nunca. Este é um app de dinheiro, e saldo,
     * posição e apuração servidos de cache sem a pessoa saber a data seriam
     * pior do que a tela vazia — sobretudo com a API hibernando no free tier,
     * onde a espera já é esperada e o número velho passaria por atual.
     *
     * `registerWhenStable:30000` espera o app estabilizar para registrar, e
     * desiste em 30s. Com o cold start de até 50 segundos do Render, registrar
     * cedo competiria com a primeira chamada pela banda do aparelho.
     */
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};
