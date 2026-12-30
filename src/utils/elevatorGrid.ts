import type { TFunction } from 'i18next';
import type { ElevatorGridRow } from '../api/elevatorService';
import type { ElevatorFullInfo } from '../types/elevator';
import type { GridViewColumn } from '../types/gridView';

/** The cells of an elevator: a row of `Elevator/GridViewData`, or an elevator in its picker. */
export type ElevatorGridCells = Pick<ElevatorGridRow, 'Id' | 'Title' | 'FloorCount' | 'BuildingTitle'>;

/** The columns of the elevators page and of the elevator picker. */
export function elevatorGridColumns(t: TFunction): GridViewColumn<ElevatorGridCells>[] {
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
      filterOperator: 'like',
    },
  ];
}

export function toElevatorGridCells(elevator: ElevatorFullInfo): ElevatorGridCells {
  return { Id: elevator.id, Title: elevator.title, FloorCount: elevator.floorCount, BuildingTitle: elevator.buildingTitle };
}
