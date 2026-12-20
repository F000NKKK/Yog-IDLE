import { Tag } from "@lezer/highlight";

export const ENUM_TYPE = "enumType";
export const ENUM_VARIANT = "enumVariant";

/** Separate roles so enums never borrow keyword or ordinary property styles. */
export const enumTags = {
  [ENUM_TYPE]: Tag.define(),
  [ENUM_VARIANT]: Tag.define(),
};
