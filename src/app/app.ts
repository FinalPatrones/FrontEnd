import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  imports: [RouterOutlet],
  selector: 'aud-raiz',
  template: '<router-outlet />',
})
export class App {}
