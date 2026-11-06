import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Tema } from './core/tema';

@Component({
  imports: [RouterOutlet],
  selector: 'aud-raiz',
  template: '<router-outlet />',
})
export class App {
  constructor() {
    inject(Tema);
  }
}
