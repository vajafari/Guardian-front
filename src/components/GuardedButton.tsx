import { isValidElement, useContext } from 'react';
import { useLocation } from 'react-router-dom';
import {
  HiOutlineBan,
  HiOutlineCheck,
  HiOutlineCreditCard,
  HiOutlineDocumentDuplicate,
  HiOutlinePencil,
  HiOutlinePlus,
  HiOutlineTrash,
  HiOutlineUpload,
  HiOutlineX,
} from 'react-icons/hi';
import { MdOutlinePunchClock } from 'react-icons/md';
import Button, { type ButtonProps } from './ui/Button/Button';
import { menuCodesForPath } from '../data/menuAccess';
import { MenuAccessContext } from '../context/menuAccessContext';

/**
 * Icons that mark a button as changing data: add, copy (DocumentDuplicate), edit, delete, cancel/void, approve/reject, send-to-device (Upload; the
 * attendance-device icon for sending a person to the devices), taking back the card of a guest (CreditCard).
 * By convention every such button in this app carries one of these icons, so the permission check lives here once instead of in each page.
 */
const WRITE_ICONS: unknown[] = [HiOutlinePlus, HiOutlinePencil, HiOutlineTrash, HiOutlineBan, HiOutlineX, HiOutlineCheck, HiOutlineUpload,
  HiOutlineDocumentDuplicate, HiOutlineCreditCard, MdOutlinePunchClock];

function isWriteButton(icon: ButtonProps['icon']): boolean {
  return isValidElement(icon) && WRITE_ICONS.includes(icon.type);
}

/**
 * The app-wide `Button` (re-exported from `components/ui`): identical to the UI kit's, except that a write button is not rendered when the
 * signed-in user only has view access to the current page's menu. The backend rejects such calls anyway; this just stops offering them.
 */
export function GuardedButton(props: ButtonProps) {
  const { pathname } = useLocation();
  // Pages outside the dashboard layout (e.g. login) have no provider and nothing to guard.
  const menuAccess = useContext(MenuAccessContext);

  if (menuAccess && isWriteButton(props.icon) && !menuAccess.canEdit(menuCodesForPath(pathname))) {
    return null;
  }
  return <Button {...props} />;
}
