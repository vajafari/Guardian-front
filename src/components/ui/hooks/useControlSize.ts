import { useConfig } from '../ConfigProvider'
import { useForm } from '../Form/context'
import { useInputGroup } from '../InputGroup/context'
import { CONTROL_SIZES } from '../utils/constants'
import type { TypeAttributes } from '../@types/common'

/**
 * The size a form control takes: its own `size`, else the input group's, else the form container's, else the app's default.
 * Every control of a form (a text box, a drop-down) reads it here, so they all have the same height.
 */
export function useControlSize(size?: TypeAttributes.ControlSize): TypeAttributes.ControlSize {
    const { controlSize } = useConfig()
    const formControlSize = useForm()?.size
    const inputGroupSize = useInputGroup()?.size
    return size || inputGroupSize || formControlSize || controlSize
}

/** The height class (`h-12`, `h-10`, ...) a text box of the same size has; a drop-down's button takes it to match. */
export function useControlHeightClass(size?: TypeAttributes.ControlSize): string {
    return CONTROL_SIZES[useControlSize(size)].h
}
