import { Controller, Get } from '@nestjs/common';
import { SpacesService } from './spaces.service';

@Controller('spaces')
export class SpacesController {
  constructor(private readonly spacesService: SpacesService) {}

  // Public, like genres and books: it is the list a booking form chooses from
  @Get()
  findAll() {
    return this.spacesService.findAll();
  }
}
