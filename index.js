import React, { forwardRef } from "react";
import { Container, Echarts } from "./src/components";

export default forwardRef(function RNEChartsPro(props, ref) {
  return (
    <Container width={props.width}>
      <Echarts {...props} ref={ref} />
    </Container>
  );
});
