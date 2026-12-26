import { Button, type ButtonProps } from "panelui-native/components/button";
import { Card, type CardProps } from "panelui-native/components/card";
export { Input as FeederInput } from "panelui-native/components/input";
import { useReducedMotion } from "react-native-reanimated";

export function FeederButton(props: ButtonProps) {
  const reduceMotion = useReducedMotion();
  return <Button variant="secondary" className="min-h-11 shadow-none" {...props} pressScale={reduceMotion ? 1 : props.pressScale} />;
}

export function FeederCard(props: CardProps) {
  return <Card className="shadow-none" {...props} />;
}
