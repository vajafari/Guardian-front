import type { IconType } from 'react-icons';
import {
  MdOutlineBed, MdOutlineCampaign, MdOutlineCategory, MdOutlineCellTower, MdOutlineEngineering, MdOutlineFitnessCenter,
  MdOutlineLocalParking, MdOutlineMeetingRoom, MdOutlinePool, MdOutlineRoofing, MdOutlineStorefront, MdOutlineWarehouse,
  MdOutlineYard,
} from 'react-icons/md';
import type { SpaceType } from '../types/buildingSpace';

/** The icon of each kind of space (BuildingSpaceTypeEnumeration): parking, storage, shop, roof, antenna, billboard, gym, pool, ... */
export const SPACE_TYPE_ICONS: Record<SpaceType, IconType> = {
  1: MdOutlineLocalParking,
  2: MdOutlineWarehouse,
  3: MdOutlineStorefront,
  4: MdOutlineRoofing,
  5: MdOutlineCellTower,
  6: MdOutlineCampaign,
  7: MdOutlineFitnessCenter,
  8: MdOutlinePool,
  9: MdOutlineMeetingRoom,
  10: MdOutlineBed,
  11: MdOutlineYard,
  12: MdOutlineEngineering,
  99: MdOutlineCategory,
};

/** For a type the list does not know. */
export const OTHER_SPACE_ICON: IconType = MdOutlineCategory;
