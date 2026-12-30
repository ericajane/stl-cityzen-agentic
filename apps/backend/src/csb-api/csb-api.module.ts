import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { CsbApiService } from './csb-api.service';
import { CsbSyncService } from './csb-sync.service';
import { NeighborhoodLookupService } from '../neighborhoods/neighborhood-lookup.service';
import { WardLookupService } from '../wards/ward-lookup.service';

@Module({
  imports: [HttpModule],
  providers: [CsbApiService, CsbSyncService, NeighborhoodLookupService, WardLookupService],
  exports: [CsbSyncService, NeighborhoodLookupService, WardLookupService],
})
export class CsbApiModule {}
