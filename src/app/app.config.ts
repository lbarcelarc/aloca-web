import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
  inject,
} from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { AuthService } from './core/services/auth.service';
import { requestStatusInterceptor } from './core/interceptors/request-status.interceptor';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes, withComponentInputBinding()),
    // Ordem importa: o contador de requisições envolve a chamada inteira,
    // inclusive a retentativa disparada pelo interceptor de auth.
    provideHttpClient(withInterceptors([requestStatusInterceptor, authInterceptor])),
    // Instancia o AuthService antes da primeira navegação: é ele quem hidrata
    // o AuthState a partir do localStorage. Sem isso, um F5 direto numa rota
    // protegida faz o guard rodar com o estado ainda vazio e expulsar para o
    // login mesmo com sessão válida.
    provideAppInitializer(() => void inject(AuthService)),
  ],
};
