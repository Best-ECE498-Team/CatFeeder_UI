# PawPlate — Detailed Design and Project Timeline

Repository reference converted from **G53 Detailed Design and Project Timeline Document-final version.docx** (Group 2026.053, dated 12 July 2026).

## How to use this file

- This is a Markdown conversion of the group's design document, not a new or revised hardware specification. Treat the original DOCX and group-approved amendments as the governing design.
- The original numbered sections, requirement IDs, tables, mathematical expressions, example payloads, and software/firmware responsibility boundaries are retained. Personal identifiers, individual student hours, the cover page, and the original page-number-based contents are omitted. Figures with repository copies link to the files in `design-assets/`. Text transcriptions are also provided for key diagrams. Refer to the DOCX for source drawings and details beyond the included figures.
- Equations and code are preserved as design reference material; conversion does not validate their engineering correctness. Do not treat planned targets or the source's specification-compliance discussion as proof of physical verification.
- Use §2 for requirement IDs, §3.1 for UART and control-board boundaries, §3.2 for thermal requirements, §3.3 for the feeding sequence/interlocks, §3.4 for power, §3.5 for food detection, §3.6 for the app/server/database, and §4.5 for hazards.
- The design specifies packet framing but does not enumerate production command IDs or complete request/reply payloads for all feeding operations. Verify the actual firmware and group-approved protocol before implementing live commands; document unresolved dependencies. Simulated behavior is not physical verification.
- Preserve the source's wording and numbering even where inconsistent. For example, §4.5.3 attributes an accessible-surface limit to NFS3, but the requirements table assigns heat safety to FS3 and lid access to NFS3. Resolve this with the group; do not silently change a requirement. Source numerical assumptions and timing also need prototype verification.

## Contents

- 1. High-Level Project Description
- 2. Project Specification (FS and NFS requirements)
- 3. Detailed Design
  - 3.1 Control Board Subsystem
  - 3.2 Thermal Subsystem
  - 3.3 Feeding Subsystem
  - 3.4 Power Subsystem Overview
  - 3.5 Food Detection Subsystem
  - 3.6 App/UI
- 4. Discussion and Project Timeline
- Acronyms
- References

---

# 1. High-Level Project Description

## 1.1. Motivation

Wet food plays an important role in feline nutrition and is widely used by cat owners. According to a recent pet feeding survey, 71% of cats consume wet food, compared to 65% that consume dry kibble [1]. Wet food provides moisture and nutritional benefits, but it spoils quickly when left at room temperature, making it difficult for owners to provide fresh meals throughout the day when they are away from home. This challenge is especially significant for working professionals, students, and pet owners who travel frequently.

At the same time, the demand for smart pet feeders continues to grow. The global smart pet feeder market was valued at USD 1,465.7 million in 2024 and is projected to reach USD 2,352.0 million by 2030, representing a compound annual growth rate (CAGR) of 8.5% [2]. This growth is driven by increasing pet ownership and adoption, which has led to a growing need for smart feeder technologies.

Wet food poses additional design challenges not fully addressed by many existing automatic feeders. Most feeders use dry kibble, which requires no active temperature control and is easier to store and dispense. Wet food feeders must address food spoilage, storage temperature, cleaning, mechanical access to the food, and safe preparation before feeding, making it a more complex engineering problem because the system must coordinate thermal control, mechanical actuation, sensing, and user interaction.

These trends highlight a huge market need for a smart feeding system that not only automates feeding schedules but also preserves wet food quality and enables remote monitoring. Therefore, this project aims to address the limitations of existing wet food feeders by developing a smart wet food feeding solution capable of improving convenience for owners while maintaining food freshness and safety.

## 1.2. Project Objective

The objective of this project is to design a smart wet food cat feeder that preserves food in a temperature-controlled storage environment, prepares a selected serving to an appropriate feeding temperature, identifies the food type in each container, and allows the owner to schedule and monitor feeding events remotely.

## 1.3. Block Diagram

A high-level architecture of the wet food feeder is shown in Figure 1.1. The high-level overview outlines the six subsystems that make up the feeder. The subsystems are explained in Table 1.1.

Figure 1.1: Overall system block diagram showing all subsystems and their connections.

![Overall system architecture](design-assets/1-1-system-architecture.jpg)

> Text reading of the figure: the SBC links the camera and computer-vision software (with controlled LED illumination) to the app/server and to the MCU through the serial interface. The MCU firmware connects to its sensor, PWM, and debug/tuning interfaces; sensor input is from the thermal subsystem and actuator outputs drive the thermal and feeding subsystems. The power subsystem supplies the feeding, control board, thermal, and food-detection subsystems. Refer to §3.6 for the server-mediated app architecture.

> Table 1.1: A high-level overview of the PawPlate system.

| **Subsystem** | **Description** |
| --- | --- |
| Thermal | Includes the Peltier cooling module and a resistive heater for temperature control, and NTCs and IR sensors for PID temperature control. A heat sink and fan remove heat from the heat side of the Peltier coolers, ensuring effective operation. |
| Control board | The microcontroller collects data from sensors and controls the actuators. It receives high-level commands from a single board computer from the food detection subsystem since it has internet access and can interact with the app. |
| Food Detection | A computer vision algorithm runs on the single-board computer for food type detection on each bowl. A camera is connected to the computer, and peripheral LEDs light up the internals of the machine for clean recognition. |
| Power | This ensures that all loads receive enough power through an AC-DC power adapter certified for use in North America. The adapter will be connected to a 100-240V, 50-60 Hz source (wall outlet). The BMS ensures a backup battery safely charges when wall power is available. During a power outage, it automatically sustains the feeder's operation. A level indicator shows remaining energy for the user. Voltage regulators will step down voltages to safe levels required by different subsystems in the feeder. |
| Feeding | Various actuators facilitate feeding; a motor rotates the bowl from cooling to heating, a servo opens a door on the lid, and a lifter module to pushes the bowl up for easier access. |
| App/UI | The user controls and monitors the feeder via a phone app. Communication between the app and feeder is through remote server via HTTP. The feeder also has an LED indicator, showing the basic state of the system and a buzzer for a feeding announcement for the cat. |

# 2. Project Specification

The project specifications are divided into functional and non-functional sections. Both functional and non-functional specifications are further categorized as either essential or non-essential.

## 2.1. Functional Specifications

Essential functional specifications are outlined in Table 2.1 below. The design must meet these requirements to implement all the subsystems in Figure 1.1.

Table 2.1: Functional Essential Specifications

| **ID** | **Subsystem** | **Specification** | **Description** |
| --- | --- | --- | --- |
| FS1 | Thermal | Cooling | The cooling of the food must reach a surface temperature of less than 6°C. |
| FS2 | Thermal | Heating | The heating of the food must be able to reach 38°C. |
| FS3 | Thermal | Heat safety | The heating module must be thermally isolated from the chassis and accessible surfaces that must not exceed between 30-42°C. |
| FS4 | Thermal | Temperature Accuracy | The heater/cooler should be able to reach the desired temperature within ±3°C. |
| FS5 | Feeding | Food tray rotation load | The actuator must be able to provide enough torque for a 1kg disk for 360 degrees. |
| FS6 | Feeding | Food tray elevation load | The actuator must be able to lift a 0.25 kg bowl. |
| FS7 | Feeding | Food tray elevation | The food served must be lifted above the lid by at least 2 cm. |
| FS8 | Power | Power distribution and regulation | All electrical loads will receive sufficient power that are regulated and within ±12% of the rated voltage level for high power consuming modules like the heating and cooling. |
| FS9 | Power | High current protection | High current loads shall be supplied with their minimum rated currents. Conductors shall be appropriately sized, and overcurrent protection will be incorporated. |
| FS10 | Control Board | Debug and tuning interface performance | The tuning and debug data transfer should not block its thread for longer than 5ms. |
| FS11 | UI | Scheduled feeding times | Users must be able to schedule feeding times wirelessly. |
| FS12 | UI | Visibility | Users must be able to see the status of the system (all temperatures and food bowl positions) from the App at any time. |
| FS13 | UI | Accessibility | Appropriate colors and font sizes shall be used to allow individuals with visual impairments to use the App. |

Non-essential functional specifications can be found in Table 2.2. These specifications are less critical to the basic operations of the wet food feeder.

Table 2.2: Functional Non-Essential Specifications

| **ID** | **Subsystem** | **Specification** | **Description** |
| --- | --- | --- | --- |
| FS15 | Control Board | Communication Latency | Communication latency between the Raspberry Pi and MCU should be within 10 ms under normal conditions. |
| FS16 | UI | History tracking | Users must be able to see a stream of logs of events that have happened in the last 30 days. |

## 2.2. Non-Functional Specifications

Non-functional essential specifications are discussed in Table 2.2.1. These specifications supplement the functional essential specifications discussed in Table 2.1 above.

Table 2.2.1: Non-Functional Essential Specifications

| **ID** | **Subsystem** | **Specification** | **Description** |
| --- | --- | --- | --- |
| NFS1 | Feeding | Food safety | All parts that may contact the food (bowls, parts of the lid, etc.) must be food safe and use food grade materials. |
| NFS2 | Feeding | Dishwasher safe | The bowls must be dishwasher safe. |
| NFS3 | Feeding | Pet can’t access unserved food | The lid must prevent pets from opening it but still provide enough space for pet access to food in the bowl and support 4kg. |
| NFS4 | Power | Battery charging | When the feeder is connected to a power source, the BMS will start charging. When manufacturers rated full voltage is reached, charging will stop automatically. Each cell will be monitored for overvoltage and overcurrent conditions to prevent battery damage. |
| NFS5 | Power/UI | Backup battery status indication | Energy remaining on the backup battery will be displayed in the App. |
| NFS6 | All | Noise control | The cat shall be provided with a peaceful feeding environment. The feeder must not produce more than 50dBA sound levels during mealtime. |

Non-functional non-essential specifications are in Table 2.2.2. These specifications are not related to the feeder’s functionality. Basic feeder characteristics like weight and cost are discussed.

Table 2.2.2: Non-Functional Non-Essential Specifications.

| **ID** | **Subsystem** | **Specification** | **Description** |
| --- | --- | --- | --- |
| NFS7 | All | Weight | Must weigh less than 10kg so that it is easy to carry. |
| NFS8 | All | Size | Must fit within a 60 cm x 60 cm x 60 cm space. |
| NFS9 | All | Cost | The total sum of costs for the components should be below the budget of \$1000. |
| NFS10 | Food detection | Number of recognizable foods | The system should be able to recognize at least 3 distinct types of foods. |
| NFS11 | Power | Backup battery life (capacity) | The backup battery must be able to power the cooling modules for at least 1 hours after a power outage. |

# 3. Detailed Design

## 3.1 Control Board Subsystem

### 3.1.1 Overview

The Control Board subsystem is the central real-time controller of the PawPlate system. It interfaces directly with all sensors and actuators, enforces system safety constraints, executes PID control algorithm, and exchanges commands and status data with the Food Detection and App/UI subsystems. The control board is implemented using an STM32G474RET microcontroller based on the ARM Cortex-M4 32-bit RISC architecture with a single-precision FPU providing sufficient computational performance for real-time control and DSP. Peripheral interfaces are selected according to the functional requirements of each device. The I2C (SMBus) bus is used to acquire non-contact temperature measurements from the infrared thermometer as process value, while a 1Mbps UART interface provides bidirectional communication with the single-board computer responsible for sensor data steaming and high-level system management. Hardware timer peripherals generate PWM signals to regulate the power delivered to the polyimide flexible heater, thermoelectric cooler, heat sink BLDC fan, and motors. ADCs sample the voltages produced by NTC thermistor voltage-divider network to monitor heater and heat sink temperatures for feedback control and overheating protection. The firmware is developed using Amazon’s FreeRTOS and adopts a modular, event-driven architecture. Communication and diagnostic services operate asynchronously through interrupt and DMA-driven peripherals to minimize processor utilization and maintain real-time system responsiveness [3].

### 3.1.2 Control Board Computing Unit

Table 3.1.0: Weighted decision matrix for computing unit

| Criterion (weight) | Shared Raspberry Pi 4B | MCU |
| --- | --- | --- |
| Mixed-signal peripheral support (0.3) | 3 | 5 |
| Deterministic Control (0.2) | 2 | 4 |
| Development Effort (0.2) | 5 | 3 |
| Computational Power (0.1) | 5 | 4 |
| Cost (0.1) | 5 | 4 |
| Power consumption (0.1) | 2 | 5 |
| **Weighted** | **3.5** | **4.2** |

Although using a Raspberry Pi could eliminate the need for a separate embedded computing platform as it is already used for food detection and the UI subsystem, it lacks analog input support and have very limited GPIO, which requires peripheral expansion hardware to meet control requirements. The Linux OS is also not designed for hard real-time applications. When hardware control tasks executing concurrently with computer vision, network communication, servicing UI, scheduling latency and timing jitter would reduce the determinism required for periodic sensor sampling, discrete PID control loops and motor control.

A microcontroller provides the most balanced solution by integrating mixed-signal peripheral support, serial communication interfaces on a single device while maintaining deterministic real-time performance and low cost. Since the team is most familiar with the STM32 architecture from courses and coops, several 64 pin STM32 families were evaluated based on control board requirements. The STM32F103RE has the lowest unit cost. However, the lack of a hardware floating-point unit (FPU) significantly increases the computational overhead of floating-point PID calculations. Compared with STM32F401RE (cost approximately CAD\$10), the STM32G474RE comes with an FPU, advanced timer peripherals, and 4 MS/s ADCs, enabling faster sensor acquisition and sufficient processing capability for concurrent FreeRTOS tasks, motor control, thermal control, communication, and diagnostics. Despite its higher cost approximately CAD\$11, the STM32G474RE offers 2x the core speed and 1.6x ADC sampling speed, which best satisfies the control board requirements and was therefore selected as the embedded computing unit.

### 3.1.3 Thermal Control Sensors Interface

Table 3.1.1: MCU peripherals for thermal sensor

| **Connected Devices** | **MCU Peripherals** | **Purpose** |
| --- | --- | --- |
| MLX90614 IR Thermometer | I2C1 | Heating position food surface temperature measurement for PID control feedback. |
| MLX90614 IR Thermometer | I2C3 | Cooling position 1 food surface temperature measurement for PID control feedback. |
| MLX90614 IR Thermometer | I2C4 | Cooling position 2 food surface temperature measurement for PID control feedback. |
| NTC Thermistor | ADC1 Channel 1 | TEC1 heat sink temperature monitoring for cooling fan speed control. |
| NTC Thermistor | ADC1 Channel 2 | TEC2 heat sink temperature monitoring for cooling fan speed control. |
| NTC Thermistor | ADC Channel 7 | Polyimide flexible heater temperature monitoring. |
| NTC Thermistor | ADC1 Channel 8 | TEC1 temperature monitoring |
| NTC Thermistor | ADC1 Channel 9 | TEC2 temperature monitoring |

The MLX90614 infrared thermometer is selected for non-contact food surface temperature measurement. It integrates the IR thermopile, amplifier, 17-bit ADC, DSP, and digital interface inside the sensor package. The sensor provides object temperature data through an SMBus and supports a measurement resolution of 0.02°C in SMBus mode and it supports SMBus clock frequencies from 10 kHz to 100 kHz, so the STM32 I2C peripherals are configured for 100 kHz standard-mode operation. Interrupt method was selected to avoid blocking other tasks [4]. Although multiple sensors share 1 SMBus, place them on separate buses reduces propagation delay, avoid preprogramming address during manufacturing and enables all 3 sensors to be sampled in parallel. The following pseudocode shows how to acquire data with non-blocking method. A binary semaphore is used to notify asynchronous data handler.

```c
void ThermalTask(void *argument) {
  for (;;) {
    osDelay(100);
    if (bIrReadBusy == false) {
      bIrReadBusy = true;
      ucIrDoneCount = 0;
      I2C_Mem_Read_IT(&hi2c1, MLX90614_ADDR, MLX90614_TOBJ1_REG, aucIrRxBuf[0], 3);
      I2C_Mem_Read_IT(&hi2c3, MLX90614_ADDR, MLX90614_TOBJ1_REG, aucIrRxBuf[1], 3);
      I2C_Mem_Read_IT(&hi2c4, MLX90614_ADDR, MLX90614_TOBJ1_REG, aucIrRxBuf[2], 3);
}
    if (osSemaphoreAcquire(xIrRxSemaphore, 0) == osOK) {
      for (uint8_t i = 0; i < IR_SENSOR_COUNT; i++) {
        uint16_t usRaw = aucIrRxBuf[i][0] | ((uint16_t)aucIrRxBuf[i][1] << 8);
        float fTempC = ((float)usRaw * 0.02f) - 273.15f;
      }
      bIrReadBusy = false;
    }
  }
}
void MLX90614_I2C_MemRxCpltCallback(I2C_HandleTypeDef *hi2c) {
  ucIrDoneCount++;
  if (ucIrDoneCount >= IR_SENSOR_COUNT) {
    ucIrDoneCount = 0;
    osSemaphoreRelease(xIrRxSemaphore);
  }
}
```

The NTC temperature sensing circuit uses five independent 10k ohm pull-up resistor dividers connected to the STM32 ADC channels. Each NTC thermistor forms the lower resistor of the divider, so the ADC voltage changes according to the thermistor resistance and measured temperature. To reduce CPU overhead and keep sampling timing consistent, ADC conversions are triggered every 1 ms by a hardware timer rather than by software polling. The ADC scans all configured NTC channels in sequence, and DMA controller transfers the conversion results directly into a memory buffer. The thermal task then reads the samples when needed, applies first order low pass IIR filtering and NTC temperature conversion, and uses the results for heater plate monitoring, cooler monitoring, and thermal safety limits. The first order low pass IIR filter follows the equation: $y\lbrack n\rbrack = \alpha\left( x\lbrack n\rbrack \right) + (1 - \alpha)y\lbrack n - 1\rbrack$

Since the thermal dynamics of the heating and cooling occurs over seconds, select cutoff frequency to be 1Hz to attenuate high-frequency electrical noises. The sampling time is 0.01s, alpha can be calculated as $\alpha = 1 - e^{- 2\pi f_{c}T_{s}} = 0.061$. The following code shows how the filter can be calculated in software.

```c
#define IIR_LOWPASS_FILTER(fInput_, pfState_, fAlpha_)  (*pfState_ += fAlpha_ * (fInput_ - *pfState_));
```

To convert ADC buffer value to temperature, we need to find the voltage from the ADC value, resistance from the divider network, then, we can calculate the temperature from the beta equation.

$V_{NTC} = \ \frac{ADC\ \_ Sample}{2^{ADC\_ Resolution} - 1}V_{REF};$ $R_{NTC} = \ R_{PU}\left( \frac{V_{NTC}}{{V_{REF} - V}_{NTC}} \right);$ $\frac{1}{\ T} = \frac{1}{T_{25}} + \frac{1}{B}ln(\frac{R_{NTC}}{R_{25}})$

Where T is the temperature in Kelvin, T25 is 298.15K, R25 is resistance at 25$℃$, and B is the beta constant. The following C code convert 1 ADC sample to temperature in $℃$.

```c
float fVoltage = (fFilteredAdc / ((1 << ADC_RESOLUTION_BITS) - 1)) * VREF;
float fResistance = (NTC_PULLUP_RES * fVoltage) / (VREF - fVoltage);
float fTemperatureC = (1.0f / ((1.0f / 298.15f) + (logf(fResistance / NTC_R25) / BETA))) - 273.15f;
```

### 3.1.4 Thermal Control PWM Interface

Table 3.1.2: MCU peripherals for thermal PWM interface

| **Connected Devices** | **MCU Peripherals** | **Purpose** |
| --- | --- | --- |
| Heater MOSFET | Timer1 Channel 4 | Heater power control. |
| TEC1 and TEC2 MOSFETs | Timer1 Channel 2, 3 | Cooler power control. |
| TEC1 and TEC2 Heatsink Fan motor MOSFETs | Timer2 Channel 2, 4 | Cooler heat dissipation control. |

The heater, TECs, and heatsink fans are driven using the timers operating in PWM mode. Hardware PWM generation provides precise timing without CPU overhead, allowing thermal controller to adjust duty cycle by loading timer compare register while timer hardware continuously generate PWM waveform. A timer’s PWM output frequency and duty cycle is given by

$$f_{PWM} = \ \frac{f_{TIM}}{(PSC + 1)(AAR + 1)}$$

$$Duty(\%) = 100\left( \frac{CCR}{AAR + 1} \right) \rightarrow CCR = \frac{Duty(\%)(AAR + 1)}{100}$$

Where PSC is the clock prescaler value, AAR is the auto reload register value and CCR is the channel compare register.

A PWM frequency of 25KHz was selected for the heater, both TECs and heatsink fan motors. This frequency is above the audible range of human hearing to minimize switch noise and provide a high frequency for average power delivery. Prescaler for the timer clock is set to 0 to maximize resolution. Since the timer 1 and 2 clock frequency is 170MHz, set $AAR = \ \ \left( \frac{f_{TIM}}{(1){(f}_{PWM})} \right) - 1 = 6799$ to achieve 25KHz frequency. For heater and coolers, PID controller can load its output to the channel compare register to modulate the duty cycle [5].

For the heatsink fans, a piecewise-linear control curve with hysteresis is used, in which the fan duty cycle increases as the heatsink temperature rises to provide additional airflow and maintain efficient heat dissipation from the TEC hot side. Since the mechanical enclosure and product assembly is not available, the exact fan curve will be obtained through empirical thermal characterization. The control curve will be tuned to maintain the heatsink below its target operating temperature while minimizing acoustic noise and power consumption under steady-state operating conditions.

### 3.1.5 Debug and Tuning Interface

A lightweight debug and tuning interface are implemented through the 460800 bps LPUART virtual COM port, with DMA used to transmit formatted printf messages without blocking the real-time control tasks. During thermal controller development, key PID variables, including the process value from the IR sensor, temperature setpoint, and controller output, are streamed to a host computer for real-time plotting, performance evaluation, and online tuning. The interface also supports diagnostic messages and system status reporting. In addition, the 32 backup registers starting at address are used to retain critical fault information, such as processor state and fault codes, so that the cause of a failure can be inspected after an MCU reset.

### 3.1.6 Serial Communication Interface

Table 3.1.3: Packet format

| Byte offset | 0 | 1 | 2 | 3 | 4 to N + 3 | N+4 | N+5 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Field | Header16 Low | Header16 High | Packet length | Instruction | Data [0… N-1] | CRC16 Low | CRC16 High |

The Raspberry Pi and MCU communicate through a 1 Mbps full-duplex UART interface using a variable length binary packet format, with DMA used to perform transmission and reception without blocking the real-time control tasks. Each packet contains two synchronization headers, a length field, a command identifier, optional data bytes, and a CRC-16 checksum. The Length field specifies the total number of bytes following it, including the command fields, payload, and CRC, allowing the receiver to determine the complete packet size immediately after reading the header. Invalid lengths, receive timeouts, and CRC failures cause the parser to discard the packet and search for the next valid header sequence. UART transmission and reception are performed using DMA to minimize CPU overhead and avoid blocking the real-time control tasks.

### 3.1.7 Motor Control

Table 3.1.4**:** Motor MCU Peripherals

| **Connected Devices** | **MCU Peripherals** | **Purpose** |
| --- | --- | --- |
| NEMA 17 stepper motor with TMC2209 driver | Timer 8 Channel 1 | Motor rotation control to move the tray 120°. |
| NEMA 17 stepper motor with TMC2209 driver | GPIO output | Motor direction control. |
| NEMA 17 tray stepper with TMC2209 driver | GPIO output | Motor enable/disable. |
| DFRobot 28BYJ-48 | Timer 3 Channel 3 | Motor rotation control to raise or lower the bowl through the lead screw on the linear actuator. |
| DFRobot 28BYJ-48 | GPIO output | Motor direction control for the lead screw to raise or lower the bowl. |
| MG90S servo motor | Timer 5 Channel 1 | Motor control to open/close the serving door. |

Two stepper motors are used for rotating the tray and a linear actuator to push up the bowls, controlled by timers in PWM mode that set rotational speed. The feeder’s tray is designed to rotate by 120° in two seconds, meaning that the PWM frequency of this motor is $\frac{120{^\circ}/2\ s}{1.8{^\circ}/step} = 33.3\ Hz$[6]. The 28BYJ-48 motor module needs a GPIO output to control the DIR pin, pulling it low rotates the lead screw on the linear actuator counterclockwise and high moves it in the opposite direction, determining the lift height of the bowl [7]. The linear actuator is designed to lift 20 mm in about 17.5 seconds, so the PWM frequency of this motor is about $\frac{\left( \frac{20\,\text{mm}}{4\,\text{mm}\text{/}\text{rev}} \right)\left( 4096\,\text{steps}\text{/}\text{rev} \right)}{17.5\,\text{s}} = \, 1.2\,\text{kHz}$[7]. The servo motor used open and close the serving door, rotating it approximately 120**°**. Unlike the stepper motors, the rotational speed is fixed and the approximate time it will take to rotate this motor 120**°** is approximately $\frac{120\mathbf{{^\circ}}}{60{^\circ}/1\ s\mathbf{\ }}\  = \ 0.2\ s$ [8]

### 3.1.8 Specification Compliance

Table 3.1.5: Control Board Specification Compliance

| **Spec** | **Evidence** |
| --- | --- |
| FS10 | The software only formats the message, starts the DMA transfer, and then immediately returns, while the DMA controller moves the data in the background. This takes in the microsecond range. |
| FS15 | The expected packet length is within 100 bytes, and the bus time of a 100 bytes packet takes $\frac{(8bits\  \times 100)}{1Mbits/s} = 800\mu s.\ $ |

### 3.1.9 Hardware: MCU-Sensor Interface

The MCU shield board provides embedded control interface between the sensors, actuators and food detection system. This board provides four main interfaces namely: the UART interface to the Raspberry Pi, sensor interface for all five NTC and 3 IR sensors, PWM control interface to door servo as well as to the heating and cooling modules through the MOSFET driver circuits.

### 3.1.10.1 NTC Sensor Interface

Figures 3.1.1 & 3.1.2 show that a voltage divider output is connected to MCU ADC pins. Since the NTC sensor resistance is about 10kΩ at room temperature (25°C), the fixed resistor, R1, is chosen to be 10kΩ 1% so that there can be equal voltage drop at room temperature when powered from the 3.3v rail. $V_{drop,\, R1} = V_{drop,\, NTC\, sensor}\, = \, 3.3\left( \frac{10k}{10k + 10k} \right)\, = \, 1.65V$.

Figure 3.1.1: Voltage divider circuit without filtering (left) and voltage divider circuit with filtering (right)

![Unfiltered NTC voltage divider](design-assets/3-1-1-ntc-voltage-divider-unfiltered.png)

![Filtered NTC voltage divider](design-assets/3-1-1-ntc-voltage-divider-filtered.png)

> Embedded graphic not included in this text reference; consult the original DOCX for the diagram, dimensions, schematic, or Gantt chart.

### 3.1.10.2 Limit Switch and Photo Sensor Interface

A limit switch is used by the MCU as home position sensor. It provides a reference point for the lifting motor after unexpected power loss or reset. Using a pull up resistor circuit, the MCU interface makes a 3.3v logic high input signal. When the switch is pressed there will be no current flowing through the switch and as a result, the MCU pin will be pulled up to 3.3v reading logic high (limit reached). For the pull up resistor, a 3.3kΩ resistor is chosen using ohms law. $I = \frac{V}{R}\, = \,\frac{3.3v}{3.3k\Omega}\, = \, 1mA$.

Figure 3.1.2: Limit switch interface (left) and photo sensor emitter & detector interface (right)

![Limit switch interface](design-assets/3-1-2-limit-switch-interface.png)

![Photo sensor interface](design-assets/3-1-2-photo-sensor-interface.png)

> Embedded graphic not included in this text reference; consult the original DOCX for the diagram, dimensions, schematic, or Gantt chart.

## 3.2 Thermal Subsystem

### 3.2.1 Overview

This subsystem maintains the required user temperature of the two-storage bowls and the food serving bowl. This subsystem is made up of eight temperature sensors (NTC and IR), two TEC coolers with heatsinks and fans, one flexible polyimide heater, and three aluminium thermal interface plates. The two cooling modules are placed below the storage bowls, and the heating module is placed under the serving bowl.

### 3.2.2 Thermal Control

Although a first-order thermal model can be derived from the thermal energy balance, accurately determining the equivalent thermal resistance, effectively the TEC cooling capacity, and thermal contact resistance is difficult for the physical prototype. As a result, a theoretical derived transfer function may not accurately represent the actual prototype. An experimental PID tuning approach was considered more suitable for determining the initial controller gains.

Table 3.2.1: Weighted decision matrix for thermal controller

| Criterion (weight) | Trial-and-Error | Z-N Close-loop | Z-N Open-loop | Cohen-Coon |
| --- | --- | --- | --- | --- |
| No Accurate plant Model Required (0.25) | 5 | 5 | 5 | 4 |
| Experimental Simplicity (0.2) | 5 | 3 | 5 | 3 |
| Safety and System Stability (0.2) | 4 | 1 | 4 | 4 |
| Suitability for Slow Thermal Systems (0.2) | 3 | 2 | 5 | 4 |
| Repeatability and Systematic Tuning (0.15) | 2 | 4 | 5 | 5 |
| **Weighted** | **3.95** | **3.05** | **4.8** | **3.85** |

For Zieglet-Nichols Open-Loop method, the PID controller is first disabled, and the thermal system is operated in open-loop mode. For cooling subsystem, a known step change $X_{o}\ $in PWM duty cycle is applied to the thermoelectric cooler. For instance, the PWM duty cycle of TEC is changing from 0% to 70%. The step response curve is experimentally obtained from an open-loop test. The cooling temperature response is expressed as a positive temperature drop: $\mathrm{\Delta}T_{c}(t) = T_{c,0} - T_{c}(t);\ T_{c,0}$ is the initial food temperature and $T_{C}(t)$ is the measured food temperature during cooling.

The heating temperature responses is expressed as: $\mathrm{\Delta}T_{h}(t) = T_{h}(t) - T_{h,0}$; $T_{h,0}$ is the initial food temperature and $T_{h}(t)$ is the measured food temperature during cooling.

The steady-state temperature change obtained from this curve is define as $M_{u}$. For each subsystem, the measured temperature data are plotted against time to obtain a process reaction curve. The Zieglet-Michols Open-Loop method uses dead time $\tau_{dead}$, response time $\tau$, steady-state response $M_{u}$ and step change $X_{o}.$ The dead time and response time is measured from step response curve. The open-loop process parameter is calculated as: $K_{o} = \frac{X_{o}}{M_{u}}\frac{\tau}{\tau_{dead}}$

Because the TEC and heater have different thermal characteristics, the resulting process parameters are expected to be different. Based on the open-loop process parameter, the controller parameters are calculated as: $K_{c} = 1.2K_{o}$;$\ T_{i} = 2\tau_{dead}$; $T_{d} = 0.5\tau_{dead}$ [9]

### 3.2.3 Heating Module

The heating module is made up of the flexible polyimide heater and the aluminum heat spreader that it attaches to. As shown in Figure 3.2.1, the NTC sensor is placed in the middle of the heater to provide feedback for the closed loop temperature control.

Figure 3.2.1: Custom designed polyimide flexible heater showing the location of the NTC[10]

![Polyimide heater and NTC location](design-assets/3-2-1-polyimide-heater-ntc.png)

> Embedded graphic not included in this text reference; consult the original DOCX for the diagram, dimensions, schematic, or Gantt chart.

### 3.2.4 Polyimide Heater Constraints and Thermal Analysis

Table 3.2.1: Polyimide Heater Constraints [11]

| **Feature/Constraint** | **Polyimide Flexible Heater** | **What it means for the design** |
| --- | --- | --- |
| Max power density | 1.0 W/cm^2 | Most significant design constraint |
| Thickness | 0.09–0.27 mm | Very thin/flexible |
| Long term operating Temperature | Below 150°C | Design control system to stay well under 150°C |
| Max operating temperature | -40°C to 200°C | 200°C is not for continuous use |
| Thermal conductivity | 0.2–0.35 W/(m·K) | Heat spreading is poor so use aluminum/metal plate |

### 3.2.45Alternative Designs

Table 3.2.2: Heater with 4cm radius (Area = 50.3cm^2)

| **Chosen power (W)** | **Power density(W/cm^2)** | **What happens** |
| --- | --- | --- |
| 20 | 0.40 | Slow heating |
| 30 | 0.60 | Slightly faster heating |
| 40 | 0.80 | Faster heating |
| 50 | 0.99 | Even faster heating |
| 60 | 1.19 | Aggressive heating |

Table 3.2.3: Heater with 5cm radius (Area = 78.5cm^2)

| Chosen power (W) | Power density(W/cm^2) | What happens |
| --- | --- | --- |
| 20 | 0.25 | Too slow |
| 30 | 0.38 | Slow |
| 40 | 0.51 | Faster heating |
| 50 | 0.64 | Slightly faster heating |
| 60 | 0.76 | Faster heating |

Since the flexible heater is designed to consume 60W, if a radius of 4cm is selected, the power density is 1.19 W/cm^2. This violates the max power density constraint shown in Table 3.2.1. The 5cm radius alternative is chosen since it gives a power density of 0.76 W/cm^2 which is below the limit.

### 3.2.6 Specification Compliance

Table 3.2.4: Thermal Subsystem Specification Compliance

| **Spec** | **Evidence** |
| --- | --- |
| FS1 | The two TEC cooling modules can reach−3.6 °C under unloaded bench conditions. |
| FS2 | The polyimide heater will transfer heat to the serving bowls has max temperature 200°C |
| FS3 | The heating module is separate from the chassis, a NTC thermistor monitors its temperature, and it will be disabled if safety limits exceeded. |
| FS4 | Heating and cooling PID loops will use temperature feedback from IR sensors to adjust the heater and TEC units’ PWM duty cycle to get a steady state of ±3°C of the setpoint. |

## 3.3 Feeding Subsystem

### 3.3.1 Overview

The Feeding subsystem moves food through the machine: it indexes the selected bowl to the serving front, exposes it to the cat, and presents it at a reachable height. It sits downstream of the Control Board and interfaces with Thermal (the heater rides the lift platform) and Power (motor rails). Three mechanisms follow: a tray indexing drive (NEMA 17 stepper), a bowl lift (28BYJ-48 + leadscrew, film heater bonded to the platform), and a serving door (MG90S servo rotating a shutter clear of the opening). The subsystem owns FS5, FS6/FS7, and NFS1 to NFS3, and contributes to NFS6 to NFS9. Each mechanism is built around a commodity actuator, so the design work is the geometry, the drive ratio, and the load path; each carries a quantified margin against the spec it owns.

### 3.3.2 Rotating Tray: Indexing Drive

Three bowls sit at 120° on the tray (bowl-centre radius Rc ≈ 90 mm, rotating mass ~0.73 kg, within FS5's 1 kg envelope). A central NEMA 17 stepper indexes a bowl to the serving front; the other two sit over Peltier cold plates [6]. The bowls rest on their plates for conduction and slide across them during a move, so the cold plates and lift platform stay coplanar in the down position.

Modelling the tray as a disc plus three point-mass bowls gives a rotating inertia $I \approx 7.2 \times 10^{- 3}\ kg\, m^{2}$. A 120° index in 2 s under a trapezoidal velocity profile needs 111 mN·m, and the budget is friction-dominated: 87 mN·m to slide three bowls across their plates at μ = 0.3, 15 mN·m of inertia, and 9 mN·m of bearing drag. Because the index is slow (~33 steps/s) the stepper runs in the flat part of its torque-speed curve, near its 0.157 N·m holding torque, leaving a 1.4× margin that meets FS5. That margin is sensitive to the sliding friction (1.9× at μ = 0.2, but only 1.1× at μ = 0.4), which couples to Thermal: the cold plates need high conductivity and low friction at once, so a polished plate finish holds μ ≤ 0.3 without hurting cooling [6].

Positioning is step counting referenced to an optical home sensor (already on the BOM), which gives the tray an absolute zero on every revolution. Between references the drive runs open-loop, and the plant justifies that: a stepper held below its pull-out torque tracks its commanded step, so a position feedback loop has no steady-state error to remove, and its resolution stays floored by the 2.83 mm step quantum at Rc. The exposure is error that accumulates, and the step pattern handles it. At 1.8°/step a 120° index is 66.67 steps, so no fixed count lands exactly; a 67/67/66 pattern sums to exactly 200 steps per revolution, so the position re-zeros every turn rather than drifting, and the home sensor recovers any missed step on the next pass. The residual error is bounded by one step and does not accumulate. The stepper wins over a DC gearmotor with an index disc (weighted 4.15 vs 2.95, mainly on positioning precision and control simplicity); a standard servo is excluded for not rotating continuously through 360°.

### 3.3.3 Bowl Lift: Leadscrew Actuator

A platform driven by a 28BYJ-48 geared stepper on a T8 leadscrew raises the serving-front bowl, switched by the ULN2003 board the motor ships with [7], [12]. The film heater is bonded to the platform, so heater and bowl travel as one and contact holds at every height. The platform sits down, coplanar with the cold plates for indexing and heating, then rises 20 mm to serve, lifting the bowl clear of the lid so the cat reaches the food without pushing its whiskers into a recess (the access problem, NFS3, that existing feeders leave unsolved). The leadscrew runs down a central column and the platform's D-profile stem slides in a matching bore, non-round to stop rotation and deep enough to react tilt. The drive is sealed below a continuous deck, with a wiper seal on the stem bore and a removable drip-catch draining spills off the screw; the bowls are dishwasher-safe (NFS2).

Figure 3.3.1: Bowl-lift cross-section.

![Bowl-lift cross-section](design-assets/3-3-1-bowl-lift-cross-section.png)

> Embedded graphic not included in this text reference; consult the original DOCX for the diagram, dimensions, schematic, or Gantt chart.

The lift load is ~0.25 kg (W = 2.45 N). Leadscrew thrust is $F = \frac{2\pi\tau\eta}{L}$, where $\eta = tan\lambda/tan(\lambda + \varphi)$ from the lead angle $\lambda = arctan(L/\pi d_{m})$ and friction angle $\varphi = arctan\mu$ [13]. With the T8 screw ($d_{m} \approx 7$ mm, $\mu \approx 0.18$, 4 mm lead) the 28BYJ-48's 34.3 mN·m output gives F = 26 N, a 10.7× margin that meets FS6 [7]. Holding needs no self-locking screw: the load reflected through the 64:1 geartrain is ~0.02 mN·m, held by gear friction at zero power, so the lead is free to be chosen for speed. The binding constraint is therefore lift time, not thrust: a 600 Hz ramped step rate raises the bowl 20 mm in ~17.5 s, clearing the FS7 minimum of 2 cm, which is acceptable since the lift runs after the multi-minute heat cycle.

Holding at zero power carries the heaviest weight below because the bowl stays up unpowered while the cat eats, and position control the next because the platform must return flush with the cold plates before the tray can index.

Table 3.3.1: Weighted decision matrix for the bowl-lift drive.

| Criterion (weight) | Leadscrew + 28BYJ-48 | Turnkey actuator | Rack & pinion | Solenoid |
| --- | --- | --- | --- | --- |
| Holds at zero power (0.30) | 5 | 5 | 1 | 2 |
| Position control (0.20) | 5 | 2 | 3 | 1 |
| Cost (0.20) | 5 | 2 | 4 | 4 |
| Integration / size (0.15) | 4 | 3 | 3 | 2 |
| Quietness, NFS6 (0.15) | 4 | 3 | 3 | 2 |
| **Weighted** | **4.7** | **3.2** | **2.6** | **2.2** |

### 3.3.4 Serving Door

The door is a flat stainless plate that rotates about the lid centre, in a plane just below the lid, driven ~120° by an MG90S servo [8]. Because it stays in its own plane it clears the vertical lift path, which a flip-up flap obstructs, and it lifts off the spindle for washing (food-safe, NFS1). Opening needs only ~32.5 mN·m against the servo's 180 mN·m stall, a 5.5× margin, since rotating in a horizontal plane has no gravity-lift term [8]. A vertical 4 kg load (a cat standing on it) is parallel to the servo's rotation axis, so it produces no torque there and is carried by the opening ledge and central spindle rather than the gear train; a 3 mm plate holds it at safety factor 9.2 even in polycarbonate, and the stainless plate is far stiffer, which meets NFS3. A weighted decision matrix favours the rotary shutter (4.70) over a flip-up flap (2.85, which obstructs the lift path) and a linear slide (3.50), on path clearance, servo isolation, and washability.

### 3.3.5 Integration

A feeding cycle runs as an ordered sequence: index, heat with the door closed, open, lift, dwell, lower, close. The three mechanisms share one workspace and can collide, so a state machine enforces the sequence and guards its transitions with interlocks: index only with the bowl down and door closed, lift only with the door open, close only with the bowl down. A colliding state is therefore unreachable and does not depend on the sequence being called correctly. The step trains are the tightest timing the MCU carries here; the lift ramps to 600 Hz, leaving its pulse ISR a 1.67 ms budget. Power supplies the tray stepper (0.35 A), lift stepper (~0.1 A/phase), and door servo (~1 A stall).

### 3.3.6 Specification Compliance

Table 3.3.2: Feeding subsystem compliance against its owned specifications.

| **Spec** | **Target** | **Evidence** |
| --- | --- | --- |
| FS5 | Rotate 1 kg tray, 360° | 1.4× torque margin at μ ≤ 0.3 (§3.3.1) |
| FS6 / FS7 | Lift 0.25 kg, ≥2 cm | 10.7× thrust margin, 20 mm stroke (§3.3.2) |
| NFS1 / NFS2 | Food-grade, dishwasher-safe | Stainless bowls and door plate, removable |
| NFS3 | Door secure, 4 kg, access | Load on ledge/spindle; lift raises food (§3.3.2–3) |
| NFS6 | ≤50 dBA (contributes) | Slow geared drives, no impact or reversing loads |

## 3.4 Power Subsystem Overview

### 3.4.1 Overview

The primary goal of the power subsystem is to safely and reliably power all-electronic components of the feeder. The power subsystem architecture is shown in Figure 3.4.1.

Figure 3.4.1: Power subsystem architecture

![Power subsystem architecture](design-assets/3-4-1-power-subsystem-architecture.png)

> Embedded graphic not included in this text reference; consult the original DOCX for the diagram, dimensions, schematic, or Gantt chart.

Power is received either from the wall adapter or the rechargeable backup battery then converted into seven different regulated voltage rails:12V/5A (x3), 12V/2A, 5.1V/3A, 5V/1A, and 3.3V/0.5A.

### 3.4.2 AC-DC Power Adapter Selection

As shown in Table 3.4.2, the feeder needs a maximum power of about 234 Watts. The selected power adapter provides 330 Watts of power. Under full load, the feeder will use $234\ *100/330\  = \ 70.9\%$ of the adapter’s rated capacity. This gives about 96 Watts of headroom which is roughly 29% of the adapter’s capacity. This reserve capacity is used for battery charging and as margin to account for various system power losses.

Table 3.4.2: Maximum power needed for entire feeder system.

| Load | Rated Voltage (V) | Rated current (A) | Min rated power (W) | Max rated power (W) |
| --- | --- | --- | --- | --- |
| STM32 MCU [3] | 4.75 to 5.25 | 0.5 | 2.375 | 2.625 |
| Pi 4 model B [14] | 5.1 | 3 | 15 | 15.3 |
| Tray Stepper-Motor [15] | 12/phase | 0.35/phase (there are two phases) | 8.4 | 8.4 |
| Lifting system Stepper-Motor [7] | 5/phase | 0.0935/phase to 0.1075/phase (there are two phases) | 0.935 | 1.075 |
| MG90S-micro servo motor [8] | 5 | 0.4 (worst case stall current) | N/A | 2 |
| Heating element | 12 | 5 | 60 | 60 |
| Cooling elements [16] Fan (x2) TEC (x2) | 12 | 5 | 120 | 144 |
| Indicator LED [17] | 3.3 | 0.02 to 0.03 | 0.066 | 0.12 |
| Lighting LEDs (x3) [17] | 5 | 0.02 | 0.192 | 0.36 |
| Fault led [17] | 3.3 | 0.02 to 0.03 | 0.066 | 0.12 |
| Optical interrupter[18] | Emitter: 3.3 Detector: 5 | 0.02 to 0.05 0.0032 to 0.01 | 0.024 0.016 | 0.06 0.05 |
| Total: |  |  |  | 234 |

### 3.4.3 The Power Path Switching Circuit

The switching circuit is connected to the wall adapter and the backup battery. This circuit selects the source with the higher voltage (by design, V<sub>wall_adapter</sub> \> V<sub>backup_battery</sub>). The device chosen for this task is LTC4412 automatic power path control. The configuration used for the feeder application is shown in Figure 3.4.3 below.

Figure 3.4.3: Automatic ideal diode controller that does not require MCU assistance [19]

![Power path controller](design-assets/3-4-3-power-path-controller.png)

> Embedded graphic not included in this text reference; consult the original DOCX for the diagram, dimensions, schematic, or Gantt chart.

For the two external P-channel MOSFETS, IRF4905PBF is selected for this application. This MOSFET’s R<sub>DS(on)</sub> is about 20mΩ which greatly reduces power losses. It would only dissipate a maximum of $P\  = I\hat{}2*R\  = \ (16.92)\hat{}2\ (0.02)\  = \ 5.7\ Watts.$

### 3.4.4 The Step-Down Voltage Regulators

Three identical step-down switching regulators (LV14540DDAR) with a rating of12V/5A are used to power the heating and the cooling modules. The schematic diagram for this regulator is shown in Figure 3.4.4 below.

Figure 3.4.4: 12V/5A voltage regulator schematic [20]

![12 V, 5 A voltage regulator schematic](design-assets/3-4-4-12v-5a-regulator.png)

> Embedded graphic not included in this text reference; consult the original DOCX for the diagram, dimensions, schematic, or Gantt chart.

To set the regulator output voltage to the required 12V, the top bottom resistor, R<sub>FBB</sub> is set to 10kΩ. So, the top feedback resistor becomes R<sub>FBT</sub> =$(Vout - 0.75)*Rfbb/0.75\  = \ (12 - 0.75)*10k\Omega/0.75\  = \ 150k\Omega.$ The switching frequency is chosen is chosen to be 300kHz and the timer resistor value is R<sub>T(300kHz)</sub> = $42904/(300)\hat{}1.088\  = \ 86.57k\Omega$. The minimum inductor value is $L\min\  = \ (Vin\_ max\  - \ Vout)*Vout/(Iout*Kind*Vin\_ max*Fsw)\  = \ (19.5 - 12)*12/(5*0.4*19.5*300,000)\  = \ 7.69\mu H$. The nearest standard inductor value is about 8.2 μH.

Desired peak to peak ripple current is Δi<sub>L</sub>= V_out(Vin_max - V_out)/Vin_max)(L)(F<sub>sw</sub>) = 12\*(19.5-12)/(19.5)(8.2)(300000) = 1. 88μA.Target output voltage ripple is set to 1% of 12V (about 120mV) and the transient deviation to 5% (about 600mV). Splitting the 120mV ripple between ΔV<sub>OUT_ESR</sub> and ΔV<sub>OUT_C</sub> terms. The ESR requirement is $ESR\  \leq \ \Delta V\_ ESR/(K\_ IND*I\_ OUT)\  \leq \ 0.06/(0.4\ *5)\  \leq \ 30m\Omega$ and the capacitance requirement is C_OUT ≥ Δi<sub>L</sub>/(8\*F<sub>sw</sub>\* ΔV<sub>OUT_C</sub>) = 1.88/(8\*300000\*0.06) = 13μF. The minimum output capacitance needed for 600mV undershoot is C<sub>OUT</sub> \> 3(I<sub>OH</sub> – I<sub>OL</sub>)/(F<sub>SW</sub>\*V<sub>US</sub>) = 3\*(5-0)/(300000\*0.6) = 83μF. The minimum capacitance needed to keep 600mV overshoot is C<sub>OUT</sub> \> [(I<sub>OH</sub>)^2– (I<sub>OL</sub>)^2] \* L/ [(V<sub>OUT</sub>+V<sub>OS</sub>)^2 – (V<sub>OUT</sub>)^2] = 5^2\*8.2 / (12.6)^2-12^2 = 13.9μF. The transient undershoot dominates therefore the output capacitor must be greater than 83μF.

For the 12V/2A power rail, the LM2673T-12 regulator is selected. The schematic diagram with used component values is shown in Figure 3.4.5. For the remaining three power rails, the same schematic is used but with different component values.

Figure 3.4.5: 12V/2A step down regulator with selected component [21]

![12 V, 2 A step-down regulator schematic](design-assets/3-4-5-12v-2a-regulator.png)

> Embedded graphic not included in this text reference; consult the original DOCX for the diagram, dimensions, schematic, or Gantt chart.

### 3.4.5 The High Current MOSFET Load Drivers

MOSFETs are used to drive the three high current loads. The MCU provides the PWM signal and external gate driver ICs drive MOSFET gates. The Peltier cooling modules use additional LC filters to operate efficiently. The IRLB3813Pbf N-channel MOSFET and MCP1407 -E/SN gate driver IC are selected. Figures 3.4.6 shows the heater and the Peltier cooler driver block diagrams.

Figure 3.4.6: Heater driver diagram (left) and Peltier driver diagram (right)

![Heater driver schematic](design-assets/3-4-6-heater-driver.png)

![Peltier driver schematic](design-assets/3-4-6-peltier-driver.png)

> Embedded graphic not included in this text reference; consult the original DOCX for the diagram, dimensions, schematic, or Gantt chart.

### 3.4.6 Specification Compliance

Table 3.4.3: Power subsystem specifications and how they are met

| **Spec** | **Evidence** |
| --- | --- |
| FS8 | Chosen adapter provides 330 Watts and the feeder’s max demand is 234 Watts. For the high current regulators, components are selected from the datasheet to allow output voltage to vary not more than 5%. |
| FS9 | Fuses rated as 6A are used for all three high current loads. 18AWG conductors are also used to handle the current. |
| NFS11 | 4S5P Panasonic CGR18650CG cell configuration is used. This gives total of 164Wh energy at nominal voltage. The coolers need about 120Watts. |
| NFS4 | Battery charger is internally connected to the wall adapter output bus. Appropriate charger and BMS are used for protection. |
| NFS5 | Smart BMS that has Bluetooth capability is selected. |

### 3.4.7 Design Alternatives and Iterations

As summarized in the table below, different architectures were considered before a final design was selected.

Table 3.4.4: Power subsystem specifications and how they are met

| **Design Alternative** | **Advantages** | **Disadvantages** |
| --- | --- | --- |
| Single 12V/15A regulator | Smaller component count and a smaller number of ICs | Larger MOSFETS and Inductor required. PCB current routing gets harder. |
| Three separate 12V/5A regulators | One load’s failure has no effect on other loads and heat is distributed throughout the PCB. | More components needed which leads to larger PCB. |
| Internally charged battery | Provides automatic charging. Easy user operation due to the one wall outlet connection. | Adapter power is shared between the feeder and the battery. |
| Externally charged battery | Main adapter’s power is not consumed by the battery. | Two wall outlets are needed. |

The three single regulators are selected for proper heat distribution, redundancy and fault isolation. The integrated charger is selected since the feeder is intended to operate automatically and require minimal user intervention.

## 3.5 Food Detection Subsystem

### 3.5.1 Overview

The Food Detection subsystem identifies the contents of each bowl before the feeding cycle begins. It consists of a Raspberry Pi 4, Raspberry Pi Camera Module 3, controlled LED lighting, local image-preprocessing software, and a remote image-classification service. The Camera Module 3 has a 12-megapixel sensor and autofocus, making it suitable for clear top-down images under controlled lighting [22], [23]. The Raspberry Pi captures the bowl currently beneath the camera, crops and preprocesses the image, and sends it to either a cloud-based vision-capable model or a self-hosted vision-language model. The supported classes are empty bowl, milk bowl, pâté wet food bowl, and stew wet food bowl.

### 3.5.2 System Operation

The subsystem scans the three bowls sequentially using a fixed camera while the feeder tray rotates each bowl beneath it. Once a bowl reaches the detection position, the LED lighting turns on and the system waits briefly for motor vibration to settle. The Camera Module 3 captures an image, and the Raspberry Pi crops, resizes, compresses, and lightly filters it using OpenCV [24].

Figure 3.5.1: Food Detection Subsystem Operation Flow Chart

![Food detection flowchart](design-assets/3-5-1-food-detection-flowchart.png)

> Flowchart transcription: start scan → capture bowl image with Pi Camera Module 3 → crop/resize/compress/smooth → send image to cloud API LLM or self-hosted VLM → classify contents and return JSON → validate and store result or mark unclear → send result to app/server → if more bowls remain, rotate next bowl and repeat capture; otherwise end scan. See the accompanying prose for illumination and settling.

After preprocessing, the image is sent to either a cloud-based vision-capable model or a self-hosted vision-language model. Ollama is one possible self-hosted interface because its vision-capable models accept images alongside text [25]. The model returns the detected content type, confidence category, and notes as structured JSON. Structured output formatting can constrain the cloud response to a predefined schema so that the Raspberry Pi and app/server can parse it consistently [26]. Invalid, unsupported, or low-confidence results are recorded as unclear.

The total time required to scan all three bowls can be represented by,

$T_{scan} = N\left( T_{capture} + T_{preprocess} + T_{classification} + T_{result} \right) + (N - 1)\left( T_{rotation} + T_{settling} \right)$,

where $N\ $is the number of bowls, $T_{capture}$ is the image-capture time,$T_{preprocess}$is the local image-processing time, $T_{classification}$ is the transmission and model-response time, and $T_{result}$ is the time required to validate and store the returned result. The Feeding subsystem specifies that each 120${^\circ}\ $tray index is completed in 2 s, giving $T_{rotation} =$ 2s. Since the first bowl is already positioned beneath the camera when the scan begins, only two rotations are required to inspect all three bowls. Therefore, the known mechanical contribution to the scan time is,

$(N - 1) \times T_{rotation} =$ (3-1)×(2) $= \ $4s.

The complete scan-time expression is therefore,

$$T_{scan} = 3\left( T_{capture} + T_{preprocess} + T_{classification} + T_{result} \right) + 4 + 2T_{settling}$$

The 4 s rotation time is established by the Feeding subsystem, while the remaining timing parameters will be measured during prototype testing. The settling delay will be selected by capturing images at different delays after rotation, while capture, preprocessing, classification, and result-handling times will be recorded using software timestamps. The validated result is stored with its bowl index and timestamp and forwarded to the App/UI subsystem. The Raspberry Pi then requests rotation of the next bowl, and the process repeats until all bowls have been scanned. Still images are used instead of continuous video to reduce processing, network traffic, and remote model requests.

### 3.5.3 Image Capture and Preprocessing Design

The Raspberry Pi prepares each image before it is transmitted to the remote vision-capable model. Since the camera and detection position are fixed, the bowl region can be calibrated once and stored using fixed crop coordinates. Cropping removes the feeder frame, nearby mechanisms, external shadows, and other background details. The Raspberry Pi camera software configures the Camera Module 3 and captures still images [23], while OpenCV performs cropping, resizing, filtering, and JPEG encoding [24]. The Camera Module 3 uses a 12-megapixel IMX708 sensor with a maximum resolution of $4608 \times 2592$ pixels [22]. Before transmission, the cropped image is resized to $512 \times 512$ pixels.

$N_{camera} =$ 4608 × 2592 = 11,943,936 pixels, $N_{processed} =$ 512×512 = 262,144 pixels.

Pixel reduction = $\left( 1 - \frac{N_{processed}}{N_{camera}} \right) \times 100$ $= \left( 1 - \frac{262,144}{11,943,936} \right) \times 100$ = 97.8%.

This corresponds to a $N_{camera}$/$N_{processed}$ = 45.6:1 reduction in pixel count. The smaller image reduces transmission and processing requirements, while the final resolution and JPEG quality will be verified experimentally to ensure that pâté and stew textures remain distinguishable. Light Gaussian smoothing may be applied to grainy images, but excessive filtering will be avoided because texture is important for classification.

### 3.5.4 Remote Vision-Language Classification

After preprocessing, the Raspberry Pi sends the cropped bowl image to a remote vision-capable model. The initial implementation uses a cloud-based multimodal model because OpenAI’s vision-capable models can accept and analyze image inputs [27]. A self-hosted vision-language model running through Ollama remains an alternative if external API dependency becomes unsuitable [25]. Both implementations use the same general interface: the Raspberry Pi submits an image and a classification prompt and receives a structured response. The prompt restricts the result to empty bowl, milk bowl, pâté wet food bowl, stew wet food bowl, or the internal fallback state unclear. Structured outputs require the response to contain the expected content_type, confidence, and notes fields [26].

```json
{
  "content_type": "pâté wet food bowl",
  "confidence": "high",
  "notes": "The bowl contains a smooth wet food texture consistent with pâté."
}
```

Before accepting the result, the Raspberry Pi checks that all required fields are present and that content_type contains one of the supported values. A response that fails validation is replaced with the unclear fallback state instead of displaying an unsupported or potentially incorrect result to the user.

### 3.5.5 Communication with App/UI

After the model result has been validated, the Raspberry Pi adds the bowl index and timestamp and forwards the completed record to the app/server as JSON. JSON is used because it can be parsed by the Raspberry Pi, backend server, database, and mobile application. The app does not need to know whether the classification was produced by a cloud-based or self-hosted model; it only receives the final bowl identifier, content label, confidence category, timestamp, and notes. This interface keeps the Food Detection subsystem separated from the App/UI subsystem: Food Detection performs image capture, preprocessing, classification, validation, and result formatting, while the app/server stores the result and presents it to the user.

An example server payload is shown below:

```json
{
  "bowl_id": 2,
  "timestamp": "2026-07-09T13:30:00",
  "content_type": "pâté wet food bowl",
  "confidence": "high",
  "notes": "The bowl contains a smooth and uniform texture consistent with pâté."
}
```

In the software implementation, the Raspberry Pi first checks that the required bowl identifier, content type, confidence, and notes fields are available. It then generates the timestamp, constructs the JSON payload, and sends it to the configured server endpoint using an HTTPS POST request. The server response is checked to confirm that the record was received successfully. If the request times out or the server is unavailable, the result is retained locally and marked for retransmission so that the bowl does not need to be photographed and classified again. This communication method allows the Food Detection and App/UI subsystems to remain independent while still exchanging a consistent bowl-status record.

### 3.5.6 Specification Compliance

Table 3.5.1: Food Detection Subsystem Specification Compliance

| **Spec** | **Evidence** |
| --- | --- |
| NFS10 | The subsystem classifies bowl contents into four defined states: empty bowl, milk bowl, pâté wet food bowl, and stew wet food bowl. This includes the required food-content classes and an empty-bowl state. |
| FS11 | Food detection supports scheduled feeding by identifying which bowl contents are available before feeding begins. |
| FS12 | Food detection results are sent to the app/server and displayed as part of the bowl status. |

### 3.5.7 Food Detection Design Alternatives

Several computer-vision approaches were considered for the Food Detection subsystem, including colour thresholding, classical image processing, CNN image classification, YOLO-style object detection, cloud-based vision processing, and self-hosted vision-language processing.

Table 3.5.2: Food Detection Subsystem Design Alternatives

| **Options** | **Advantages** | **Disadvantages** | **Decision** |
| --- | --- | --- | --- |
| Colour thresholding | Simple and fast. | Wet foods can have similar colours, and lighting changes can reduce reliability. | Rejected |
| CNN image classifier | Learns colour and texture features, works well when one bowl is imaged at a time. | Requires labelled training images. | Rejected |
| YOLO object detection | Can locate and classify objects in the image. | Requires bounding-box labels, has higher processing load, and object localization is unnecessary. | Rejected |
| Cloud API vision-language model | No training dataset required; strong zero-shot classification; low setup time; low expected cost for scheduled scans. | Requires internet access and depends on external API availability. | Selected for prototype |
| Self-hosted vision-language model | Avoids per-request API cost and can use a local or cloud-hosted server | Requires server hardware, setup, maintenance, and may have slower or less accurate results | Retained as final-design alternative |

A cloud-based vision-capable model was selected for the first prototype because the contents differ mainly by texture and appearance. Colour thresholding and classical image processing may be unreliable because pâté and stew can have similar colours, while milk and stainless-steel surfaces can produce glare. A CNN classifier would require collecting and labelling a varied dataset, and YOLO is unnecessary because only one mechanically positioned bowl appears in each image. The cloud-based approach therefore provides the best balance between development time, classification flexibility, and implementation complexity [9]. The self-hosted option remains available if reducing API dependency or external image transmission becomes a higher priority.

## 3.6 App/UI

Figure 3.6.1: Class diagram

![App class diagram](design-assets/3-6-1-app-class-diagram.png)

Class diagram transcription (conceptual, not an exact implementation contract):

| Class | Fields shown | Methods shown |
| --- | --- | --- |
| FeederSchedule | feeder_id: String; scheduled_time: LocalTime; enabled: Boolean | create(): Boolean; update(): Boolean; delete(): Boolean |
| ScheduleView (UI) | — | displaySchedules(schedules: List<FeedingSchedule>): void; addSchedule(time: LocalTime): void; editSchedule(scheduleId: String): void; deleteSchedule(scheduleId: String): void; showMsg(msg: String): void |
| FeederStatus | feeder_id: String; bowl_position: String; temperature: Float; content_type: String; confidence: String; last_updated: LocalTime | update_status(): void; is_connected(): Boolean |
| StatusView (UI) | — | displayStatus(status: FeederStatus): void; displayTemperature(temp: Float): void; displayBowlPosition(position: String): void; displayAlert(alert: Alert): void; displayBatteryLevel(): void |
| Alert (UI) | severity: String; msg: String; acknowledged: Boolean | is_acknowledged(): Boolean; displayAlert(): void |
| HistoryLog | event_id: String; event_type: String; severity: String; details: String | — |
| HistoryView (UI) | — | getHistory(): List<HistoryLog>; displayHistory(logs: List<HistoryLog>): void |

The diagram connects ScheduleView to FeederSchedule, StatusView and Alert to FeederStatus, and HistoryView to HistoryLog. The original uses both FeederSchedule and FeedingSchedule naming; confirm the intended name in the existing code.

### 3.6.1 Overview

The App/UI subsystem provides the user interface for the feeder. It is implemented in React Native, consisting of three main pieces of UI for managing feeding times, real-time system monitoring, and viewing past feeding activity. The app does not directly interact with the hardware of the feeder, instead it communicates with a server using API requests and receives data in JSON format. The server is responsible for storing schedules, receiving feeder status data, and storing history logs for the app.

### 3.6.2 App Interface

The status UI displays the temperature, bowl position, and type of wet food in the feeder. The app periodically poll for updates and retrieves data from the server in JSON format, storing the data as a FeederStatus object for each bowl. The user is notified through push notifications handled by the Alert class for when feedings occur or abnormal conditions (i.e. unsafe temperature). The scheduling UI allows users to view and changes feeding times, which is represented by a FeedingSchedule object and managed by ScheduleView. The app displays a confirmation message or an error message depending on the response from the server. The history log screen allows users to view previous feeder events from the last 30 days which will be stored as a HistoryLog object, displayed through HistoryView.

The app follows relevant WCAG (Web Content Accessibility Guidelines) accessibility principles to improve usability for users with visual impairments. This includes making sure that the app will not rely on colour alone for status and warnings, instead using colour in conjunction with text and icons. For font readability, the app will support scalable text and flexible layouts instead of fixed-size text boxes to accommodate for large text without losing content or functionality [29].

### 3.6.3 Database

Figure 3.6.2: E-R Diagram

![Database entity-relationship diagram](design-assets/3-6-2-database-er-diagram.png)

Entity-relationship diagram transcription (original field names; PK = primary key, FK = foreign key):

| Entity | Fields shown |
| --- | --- |
| Feeder | feeder_id (PK), is_active |
| Status | feeder_id (FK, PK), timestamp, heating_bowl_temp, cooling_bow1_temp, cooling_bow2_temp, bowl_position, battery_level |
| Bowl | bowl_id (PK), feeder_id (FK) |
| BowlDetection | bowl_id (FK, PK), timestamp, content_type, confidence, notes |
| FeedingSchedule | schedule_id (PK), feeder_id (FK), scheduled_time, enabled |
| HistoryLog | event_id (PK), feeder_id (FK), event_type, severity, details |

The conceptual model has one Status per Feeder, and associates bowls, schedules, and history logs with Feeder; BowlDetection is associated with Bowl. The graphic uses the spellings `cooling_bow1_temp` and `cooling_bow2_temp` and marks `bowl_id` as FK/PK for BowlDetection; resolve naming, cardinality, and key design against the implemented data model rather than treating the diagram as a migration specification.

The app communicates with a server that accesses a database containing the feeder’s current status, scheduled feedings, and history logs. The server communicates with the feeder through it’s Raspberry Pi. A relational SQL database was selected because status, schedule, and history record belongs to a specific feeder. Although a NoSQL database offers more flexibility, this is unnecessary because the required relationships between different datapoints is well-defined [21].

The database’s central entity is each feeder since all the information displayed by the app is associated with a physical feeder. Separate user-account entities were considered, but user-profile and account management are outside the main scope of the project. Organizing the data around a unique feeder identifier reduces implementation complexity while still allowing the status, schedules, and history records of each feeder to be stored and retrieved independently [21].

The largest amount of storage in the database is for logging events over the past 30 days. This amount can be calculated by: $\frac{number\ of\ records}{day} \times \frac{btyes}{record} \times 30\ days.$ Assume that on average 15 logged events occur per day to account for the number of feedings, changes to feeding times, warnings, etc. An estimated record size of 500 bytes/record to include id, event data, and timestamp means that the history logs need 0.28 MB of data with 25% additional capacity for overhead [21]. As a result, database for this project is very small and can be stored on the same server as the backend for this app.

Additionally, the app polls to retrieve feeder’s current status, so the server needs to be able to handle continuous requests to update and read data. However, the amount of data operations for this project are also very small. For example, if the feeder’s status is updated and retrieved every 5 seconds, then in the worse case scenario where the app is open for a full 24 hours, the amount of database operations on average is roughly 34 560/day since other operations like changing schedule times occurs less frequently [21].

### 3.6.4 Specification Compliance

Table 3.6.1: App/UI Subsystem Specification Compliance

| **Spec** | **Evidence** |
| --- | --- |
| FS11 | The app’s scheduling UI will send feeding schedule timing updates over HTTPs requests to a remote server. |
| FS12 | The feeder sends all temperature measurements and the current bowl position to a remote server through the Raspberry Pi that the app wirelessly will retrieve and display. |
| FS13 | The app follows relevant WCAG (Web Content Accessibility Guidelines) accessibility principles for users with visual impairments. |
| FS16 | The app’s history UI retrieves logs of important events from a remote server from the last 30 days. |
| NFS5 | The status UI retrieves the remaining battery life of the backup battery from the remote server. |

# 4. Discussion and Project Timeline

## 4.1 Evaluation of Final Design

The final design meets all the essential functional and non-functional specifications presented in the project requirements and successfully achieves the primary project objectives. The system integrates temperature-controlled food storage, automatic food warming, food type detection, and remote scheduling into a single embedded system. Careful selection of hardware components, including the STM32 microcontroller, temperature sensors, thermoelectric cooling and heating system, and battery backup, ensured that the design satisfies the required performance, safety, and reliability specifications. The software architecture was developed using a modular, real-time approach with FreeRTOS, allowing efficient sensor acquisition, control, and communication.

## 4.2 Use of Advanced Knowledge

During the design stages of the project, several upper-year ECE courses are greatly related to the design of our subsystems. For our App/UI subsystem, ECE 356 knowledge was used since the system requires storage and retrieval of feeding schedules, feeder status data, and history logs through server-side data management. ECE 358 knowledge is also used for the Food Detection and App/UI subsystems since the app and Raspberry PI communicate with each other using API requests and JSON data, which requires reliable client-server network communication. The control board subsystem is most closely related to ECE 350 and ECE 455 because the firmware uses FreeRTOS, deterministic task scheduling, and real-time embedded software design. The control board subsystem is also highly related to ECE 380 since the control board implements feedback-based PID control for thermal regulation and actuator control. ECE 463 knowledge is used for the power subsystem because the subsystem contains power conditioning, AC-DC conversion, and voltage regulation. For the feeding subsystem, the tray's inertia-and-friction torque budget and its trapezoidal index profile are an inverse-dynamics and trajectory-generation problem (ECE 486). The indexing drive is modelled as a plant, and its position error analysed as a bounded, non-accumulating quantization error of a sampled actuator (ECE 380, ECE 481). The feeding cycle is enforced as an interlocked state machine under a bounded step-ISR budget (ECE 455). The leadscrew is sized from power-screw theory, deriving efficiency from the lead and friction angles and the back-driving condition from the reflected geartrain load [13].

## 4.3 Creativity, Novelty, Elegance

The proposed design is innovative because it integrates refrigeration, food warming, automated dispensing, computer vision, and remote mobile control into a single smart wet food feeder. Unlike existing commercial feeders that primarily dispense dry food, our system stores wet food using thermoelectric cooling and warms each serving immediately before dispensing. The modular architecture separates the power, control, thermal, feeding, vision, and user interface subsystems, making the design scalable and easy to maintain. Closed-loop temperature control, backup battery support, and integrated safety monitoring provide an elegant and reliable solution while improving both pet safety and user convenience.

## 4.4 Student Hours

[Individual student records omitted from this repository reference; see the original document if needed.]

## 4.5 Potential Safety Hazards

### 4.5.1 Electrical fire

Continuous operation of the TEC cooler, heater, and motors draws significant current, and a wiring fault or short circuit generates excessive heat. The design uses correctly rated wire, fuse protection, current limiting, and the BMS.

### 4.5.2 Pinching and entrapment at the bowl lift

The lift raises a powered platform through the lid opening; into the space the cat puts its head. The leadscrew delivers 26 N of thrust against a 2.45 N load, so an obstruction does not simply stall it. The platform travels at roughly 1.1 mm/s, which makes entrapment slow rather than sudden, but slow is not safe on its own. The driver's coil current is limited to what the real 2.45 N load requires rather than to the screw's full capability, and firmware timeout cuts drive current when the commanded step count and the home reference disagree, which is the signature of a jam.

### 4.5.3 Heated surfaces within reach of the cat

The film heater is bonded to the lift platform, so a heated surface travels into the serving front where the cat feeds. Food is served at 38 °C and NFS3 caps every cat-accessible surface at 42 °C. Heating is interlocked to the bowl-down state so the platform only rises once the heat cycle has ended, and the closed-loop thermal control holds the surface limit rather than relying on a timed cutoff.

## 4.6 Project Timeline

Figure 4.6.1: Gantt chart for plan of project document, prototype, and presentation

![Deliverables Gantt chart](design-assets/4-6-1-deliverables-gantt-chart.png)

> Embedded graphic not included in this text reference; consult the original DOCX for the diagram, dimensions, schematic, or Gantt chart.

Figure 4.6.2: Gantt chart for plan of project design

![Project design Gantt chart](design-assets/4-6-2-project-design-gantt-chart.png)

> Embedded graphic not included in this text reference; consult the original DOCX for the diagram, dimensions, schematic, or Gantt chart.

Based on the planned timeline, approximately 70% of the prototype is expected to be completed by the end of ECE498A. During the Fall term, some group members will continue working on the project, focusing on design refinement and partial integration.

# Acronyms

**ARM** Advanced RISC Machines

**ADC** Analog-to-Digital Converter

**BMS** Battery Management System

**DMA** Direct Memory Access

**DSP** Digital Signal Processing

**RISC** Reduced Instruction Set Computer

**I2C** Inter-Integrated Circuit

**IIR** Infinite Impulse Response

**K<sub>IND</sub>** Ripple ratio of the inductor ripple current

**V<sub>US</sub>** Target output voltage undershoot

**ESR** Equivalent series resistance

**UART** Universal Asynchronous Receiver/Transmitter

**NTC** Negative Temperature Coefficient

**RTOS** Real-Time Operating System

**TEC** Thermoelectric Cooler

**FPU** Floating-Point Unit

**FPGA** Field Programmable Gate Array

**I<sub>OL</sub>** Low level output current

**I<sub>OH</sub>** High level output current

**V<sub>OS</sub>** Target output voltage overshoot

# References

[1] “7 Top Pet Ownership, Feeding Trends in US,” Petfood Industry, Aug. 22, 2025. [Online]. Available: <https://www.petfoodindustry.com/pet-food-market/market-trends-and-reports/article/15753693/7-top-pet-ownership-feeding-trends-in-us>. Accessed: Jun. 4, 2026.

[2] Grand View Research, “Smart Pet Feeder Market Size, Share & Trends Analysis Report,” Grand View Research. [Online] Available: <https://www.grandviewresearch.com/industry-analysis/smart-pet-feeder-market-report>. Accessed: Jun. 4, 2026. 

[3] “STM32G474xB STM32G474xC STM32G474xE.” Accessed: July 12, 2026. [Online]. Available: <https://www.st.com/resource/en/datasheet/stm32g474re.pdf>

[4] Melexis, “Digital plug & play infrared thermometer in a TO-can,” *Melexis*, 2019. <https://www.melexis.com/en/product/mlx90614/digital-plug-play-infrared-thermometer-to-can>.

[5] “RM0440 Reference manual STM32G4 Series advanced Arm ® -based 32-bit MCUs,” 2022. Accessed: July 12, 2026. [Online]. Available: <https://www.st.com/resource/en/reference_manual/rm0440-stm32g4-series-advanced-armbased-32bit-mcus-stmicroelectronics.pdf>

[6] Adafruit Industries, "Stepper Motor - NEMA-17 size - 200 steps/rev, 12V 350mA," Adafruit, Accessed: Jul. 11, 2026. [Online]. Available: <https://cdn-shop.adafruit.com/product-files/324/P324+C140-A+datasheet.jpg>

[7] Kiatronics, "28BYJ-48 – 5V Stepper Motor," Mouser Electronics, Accessed: Jul. 11, 2026. [Online]. Available: <https://www.mouser.com/datasheet/2/758/stepd-01-data-sheet-1143075.pdf>

[8] TowerPro, "MG90S Micro Servo," Electronicos Caldas, Accessed: Jul. 11, 2026. [Online]. Available: <https://www.electronicoscaldas.com/datasheet/MG90S_Tower-Pro.pdf>

[9] J. Bennett, A. Bhasin, J. Grant, and W. C. Lim, “9.3: PID tuning via classical methods,” *Engineering LibreTexts*. Accessed: Jul. 12, 2026. [Online]. Available: [https://eng.libretexts.org/Bookshelves/Industrial_and_Systems_Engineering/Chemical_Process_Dynamics_and_Controls\_(Woolf)/Proportional-Integral-Derivative\_(PID)\_Control/PID_Tuning_via_Classical_Methods](https://eng.libretexts.org/Bookshelves/Industrial_and_Systems_Engineering/Chemical_Process_Dynamics_and_Controls_(Woolf)/09%3A_Proportional-Integral-Derivative_(PID)_Control/9.03%3A_PID_Tuning_via_Classical_Methods)

[10]  Flexible heater online quote, <https://flexheater.jlcpcb.com/quote> (accessed Jul. 11, 2026). 

[11]  Capabilities - flex heater - JLCPCB, <https://flexheater.jlcpcb.com/capabilities> (accessed Jul.11,2026). 

[12] DFRobot, "28BYJ-48 Stepper Motor with ULN2003 Driver Board," DFRobot, Accessed: Jul. 11, 2026. [Online]. Available: <https://www.dfrobot.com/product-2979.html>

[13] R. G. Budynas and J. K. Nisbett, *Shigley's Mechanical Engineering Design*, 11th ed. New York, NY, USA: McGraw-Hill Education, 2020, ch. 8.

[14]  Buy A raspberry pi 15W USB-C power supply – raspberry pi, <https://www.raspberrypi.com/products/type-c-power-supply/> (accessed Jul. 13, 2026). 

[15] High Torque Stepper Motor,<u> </u><https://cdn-shop.adafruit.com/product-files/324/P324+C140-A+datasheet.jpg>(accessed Jul. 12, 2026) 

[16]  Peltier Thermo-Electric Cooler Module+Heatsink Assembly - 12V 5A, <https://mm.digikey.com/Volume0/opasdata/d220001/medias/docus/2239/1335_Web.pdf><u> </u>(accessed jul. 12, 2026) 

[17]  Lite-on DCC Release Lite-On Technology Corp. / Optoelectronics, <https://mm.digikey.com/Volume0/opasdata/d220001/medias/docus/5522/LTL-4231N_RevE_1-26-13.pdf> (accessed Jul. 12, 2026). 

[18] EE-SX3081, 4081 - omron, <https://www.yumpu.com/en/document/view/24956345/ee-sx3081-4081-omron> (accessed Jul. 12, 2026). 

[19] LTC4412 1 rev. C for more information [www.analog.com](https://www.analog.com/) document feedback, <https://www.analog.com/media/en/technical-documentation/data-sheets/ltc4412.pdf> (accessed Jul. 12, 2026). 

[20] LV14540 simple Switcher® Power Converter 40V, 5A, 2MHz step-down converter, <https://www.ti.com/lit/ds/symlink/lv14540.pdf?ts=1762061840010> (accessed Jul. 12, 2026).

[21] LM2673 SIMPLE SWITCHER® 3-A Step-Down Voltage Regulator With Adjustable CurrentLimit. <https://mm.digikey.com/Volume0/opasdata/d220001/medias/docus/4846/DS_296_LM2673.pdf>  (accessed Jul. 12, 2026) 

[22] Raspberry Pi Ltd., “Raspberry Pi Camera Module 3,” Raspberry Pi, Accessed: Jul. 10, 2026. [Online]. Available: <https://www.raspberrypi.com/products/camera-module-3/>

[23] Raspberry Pi Ltd., “Camera software,” Raspberry Pi Documentation, Accessed: Jul. 10, 2026. [Online]. Available: <https://www.raspberrypi.com/documentation/computers/camera_software.html>

[24] OpenCV, “OpenCV-Python Tutorials,” OpenCV Documentation, Accessed: Jul. 10, 2026. [Online]. Available: <https://docs.opencv.org/4.x/d6/d00/tutorial_py_root.html>

[25] Ollama, “Vision,” Ollama Documentation, Accessed: Jul. 10, 2026. [Online]. Available: <https://docs.ollama.com/capabilities/vision>

[26] OpenAI, “Structured model outputs,” OpenAI API Documentation, Accessed: Jul. 10, 2026. [Online]. Available: <https://developers.openai.com/api/docs/guides/structured-outputs>

[27] OpenAI, “Images and vision,” OpenAI API Documentation, Accessed: Jul. 10, 2026. [Online]. Available: <https://developers.openai.com/api/docs/guides/images-vision>

[28] OpenAI, “Pricing,” OpenAI API Documentation, Accessed: Jul. 10, 2026. [Online]. Available: <https://developers.openai.com/api/docs/pricing>

[29] World Wide Web Consortium, “Web Content Accessibility Guidelines (WCAG) 2.1,” W3C Recommendation, May 6, 2025. [Online]. Available: <https://www.w3.org/TR/WCAG21/>

[30] A. Silberschatz, H. F. Korth, and S. Sudarshan, Database System Concepts, 7th ed. New York, NY, USA: McGraw-Hill Education, 2020.
