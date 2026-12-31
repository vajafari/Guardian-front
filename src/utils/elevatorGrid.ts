import type { TFunction } from 'i18next';
import type { ElevatorGridRow } from '../api/elevatorService';
import type { ElevatorFullInfo } from '../types/elevator';
import type { GridViewColumn } from '../types/gridView';
import { recordFilter } from './gridViewFilters';

/** The cells of an elevator: a row of `Elevator/GridViewData`, or an elevator in its picker. */
export type ElevatorGridCells = Pick<ElevatorGridRow, 'Id' | 'Title' | 'FloorCount' | 'BuildingId' | 'BuildingTitle'>;

/** The columns of the elevators page and of the elevator picker. The buildings that the filter offers are those of `elevators`. */
export function elevatorGridColumns(t: TFunction, elevators: readonly ElevatorGridCells[]): GridViewColumn<ElevatorGridCells>[] {
  return [
    {
      propertyName: 'Title',
      header: t('elevators.fields.title'),
      sortable: true,
      filterOperator: 'like',
    },
    {
      propertyName: 'FloorCount',
      header: t('elevators.fields.floorCount'),
      sortable: true,
    },
    {
      propertyName: 'BuildingTitle',
      header: t('elevators.fields.building'),
      sortable: true,
      filter: recordFilter(elevators, 'BuildingId', ['BuildingTitle'], (row) => row.BuildingTitle),
    },
  ];
}

export function toElevatorGridCells(elevator: ElevatorFullInfo): ElevatorGridCells {
  return {
    Id: elevator.id, Title: elevator.title, FloorCount: elevator.floorCount, BuildingId: elevator.buildingId, BuildingTitle: elevator.buildingTitle,
  };
}
