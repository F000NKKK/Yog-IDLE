import { ContextMenu, useContextMenu, Button, HexColorField, Icon, IconButton, Spacer } from "substrate-platform-ui";
import { layerIndex } from "../contentModel";
import type { ContentView } from "../contentView";

/** An item sprite's layers: their textures, tint previews, order — and converting the sprite to elements. */
export function LayersPanel({ view }: { view: ContentView }) {
  const { readOnly } = view.props;
  const layerMenu = useContextMenu<string>();
  const { t, resolved, setPaintSlot } = view.m;
  const { activeSlot, layers, addLayer, removeLayer, moveLayer, shownImages, convertToElements } = view.pt;
  const index = activeSlot ? layerIndex(activeSlot) : -1;
  return (
    <>
      <div className="content-pane-header">
        <span>{t("Layers")}</span>
        <Spacer />
        <IconButton title={t("Add Layer")} disabled={readOnly} onClick={addLayer}>
          <Icon name="plus" />
        </IconButton>
        <IconButton title={t("Move Up")} disabled={readOnly || !activeSlot || index <= 0} onClick={() => activeSlot && moveLayer(activeSlot, -1)}>
          <Icon name="arrowUp" />
        </IconButton>
        <IconButton title={t("Move Down")} disabled={readOnly || !activeSlot || index < 0 || index >= layers.length - 1} onClick={() => activeSlot && moveLayer(activeSlot, 1)}>
          <Icon name="arrowDown" />
        </IconButton>
        <IconButton title={t("Remove Layer")} disabled={readOnly || layers.length < 2 || !activeSlot} onClick={() => activeSlot && removeLayer(activeSlot)}>
          <Icon name="trash" />
        </IconButton>
      </div>
      <ul className="content-elements content-layers" role="listbox">
        {[...layers].reverse().map((slot) => {
          const value = resolved.textures[slot];
          return (
            <li key={slot} role="option" aria-selected={slot === activeSlot} className={slot === activeSlot ? "selected" : undefined} onClick={() => setPaintSlot(slot)} onContextMenu={(e) => {
              if (e.defaultPrevented) return;
              e.stopPropagation();
              setPaintSlot(slot);
              layerMenu.openAtPoint(slot, e);
            }}>
              <span className="content-layer-thumb">{value && shownImages[value] && <img src={shownImages[value]?.url} alt="" />}</span>
              <span className="content-element-name" title={value}>
                {slot}
                <span className="content-element-size"> {value ?? ""}</span>
              </span>
              <TintPicker view={view} index={layerIndex(slot)} />
            </li>
          );
        })}
      </ul>
      <ContextMenu target={layerMenu.target} items={layerMenu.target ? [
        { label: t("Copy"), disabled: !resolved.textures[layerMenu.target.node], onSelect: () => { void navigator.clipboard.writeText(resolved.textures[layerMenu.target!.node] ?? "").catch(() => {}); } },
        { label: t("Move Up"), disabled: readOnly || layerIndex(layerMenu.target.node) <= 0, onSelect: () => moveLayer(layerMenu.target!.node, -1) },
        { label: t("Move Down"), disabled: readOnly || layerIndex(layerMenu.target.node) >= layers.length - 1, onSelect: () => moveLayer(layerMenu.target!.node, 1) },
        { label: t("Remove Layer"), disabled: readOnly || layers.length < 2, destructive: true, onSelect: () => removeLayer(layerMenu.target!.node) },
      ] : []} onClose={layerMenu.close} />
      <p className="content-note">{t("Paint the layers here or right on the model. To shape the item in 3D, convert it to elements.")}</p>
      <div className="content-pane-actions">
        <Button variant="subtle" disabled={readOnly} onClick={() => void convertToElements()}>
          {t("Convert to 3D Elements")}
        </Button>
      </div>
    </>
  );
}

/** A layer's tint preview and its explicit context actions. */
function TintPicker({ view, index }: { view: ContentView; index: number }) {
  const { t, tints, setTints } = view.m;
  const menu = useContextMenu<void>();
  return (
    <>
      <HexColorField className="content-tint" title={t("Tint preview (tint index {n})", { n: index })}
        value={tints[index] ?? "#ffffff"} preview={tints[index] ?? "transparent"}
        onContextMenu={(e) => { e.stopPropagation(); menu.openAtPoint(undefined, e); }}
        onChange={(value) => setTints((m) => ({ ...m, [index]: value }))} />
      <ContextMenu target={menu.target} items={[
        { label: t("Copy"), disabled: !tints[index], onSelect: () => { void navigator.clipboard.writeText(tints[index] ?? "").catch(() => {}); } },
        { label: t("Clear Tint"), disabled: !tints[index], onSelect: () => setTints(({ [index]: _, ...rest }) => rest) },
      ]} onClose={menu.close} />
    </>
  );
}
